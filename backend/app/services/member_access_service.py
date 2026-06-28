"""Сервис смены access_level и передачи владения командой."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import has_permission
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.realtime.builders import membership_access_changed_event, ownership_transferred_event
from app.realtime.publisher import RealtimePublisher
from app.repositories import membership_repo, team_repo
from app.schemas.leader import MemberRead
from app.services import billing_service
from app.services.leader_service import LeaderService
from app.services.notification_service import NotificationService

logger = logging.getLogger(__name__)

_ASSIGNABLE = {AccessLevel.MEMBER, AccessLevel.SONG_EDITOR, AccessLevel.LEADER}


class MemberAccessService:
    """Смена уровня доступа участника и передача владения."""

    def __init__(
        self,
        db: AsyncSession,
        redis: Redis,
        realtime: RealtimePublisher | None = None,
    ) -> None:
        self._db = db
        self._leader = LeaderService(db)
        self._notify = NotificationService(redis)
        self._realtime = realtime

    async def update_member_access(
        self,
        *,
        team_id: uuid.UUID,
        membership_id: uuid.UUID,
        new_level: AccessLevel,
        actor: Membership,
    ) -> MemberRead:
        """Меняет access_level участника (только owner).

        Raises:
            NotFoundError: участник не найден.
            PermissionDeniedError: нет прав или запрещённая цель.
            ValidationError: недопустимый уровень.
        """
        actor_level = AccessLevel(actor.access_level)
        if not has_permission(actor_level, "member.set_access"):
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")

        row = await membership_repo.get_member_with_user(self._db, membership_id=membership_id)
        if row is None or row[0].team_id != team_id:
            raise NotFoundError("Участник не найден в этой команде")
        target, _user = row

        self._ensure_can_change_access(actor=actor, target=target, new_level=new_level)

        old_level = AccessLevel(target.access_level)
        if old_level == new_level:
            return await self._leader.get_member(team_id=team_id, membership_id=membership_id)

        team = await team_repo.get_by_id_for_update(self._db, team_id=team_id)
        if team is None:
            raise NotFoundError("Команда не найдена")

        if new_level == AccessLevel.LEADER and old_level != AccessLevel.LEADER:
            await billing_service.check_moderator_limit(self._db, team_id=team_id, increment=1)

        now = datetime.now(UTC)
        await membership_repo.update_access_level(
            self._db,
            membership=target,
            access_level=new_level.value,
            changed_at=now,
        )
        await self._db.commit()

        await self._notify.access_level_changed(
            team_id=team_id,
            membership_id=membership_id,
            old_level=old_level.value,
            new_level=new_level.value,
        )

        if self._realtime is not None:
            team = await team_repo.get_by_id(self._db, team_id=team_id)
            rt_event = membership_access_changed_event(
                team_id=team_id,
                membership_id=membership_id,
                user_id=target.user_id,
                team_name=team.name if team else "Команда",
                new_level=new_level.value,
                old_level=old_level.value,
                actor_user_id=actor.user_id,
            )
            await self._realtime.publish_to_user(target.user_id, rt_event)
            await self._realtime.publish_to_team(
                team_id,
                rt_event,
                exclude_user_id=actor.user_id,
            )

        logger.info(
            "Изменён access_level участника",
            extra={
                "team_id": str(team_id),
                "membership_id": str(membership_id),
                "old_level": old_level.value,
                "new_level": new_level.value,
                "actor_membership_id": str(actor.id),
            },
        )
        return await self._leader.get_member(team_id=team_id, membership_id=membership_id)

    async def transfer_ownership(
        self,
        *,
        team_id: uuid.UUID,
        target_membership_id: uuid.UUID,
        actor: Membership,
    ) -> MemberRead:
        """Передаёт владение командой другому участнику.

        Raises:
            NotFoundError: команда или участник не найдены.
            PermissionDeniedError: только текущий владелец.
            ValidationError: недопустимая цель.
        """
        team = await team_repo.get_by_id_for_update(self._db, team_id=team_id)
        if team is None:
            raise NotFoundError("Команда не найдена")

        actor_row = await membership_repo.get_by_id(self._db, membership_id=actor.id)
        if actor_row is None or actor_row.team_id != team_id:
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")
        actor = actor_row

        if AccessLevel(actor.access_level) != AccessLevel.OWNER:
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")
        if team.owner_user_id != actor.user_id:
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")

        row = await membership_repo.get_member_with_user(
            self._db, membership_id=target_membership_id
        )
        if row is None or row[0].team_id != team_id:
            raise NotFoundError("Участник не найден в этой команде")
        target, target_user = row

        if target.id == actor.id:
            raise PermissionDeniedError("Нельзя передать владение самому себе")
        if not target.is_active:
            raise ValidationError("Нельзя передать владение неактивному участнику")
        if AccessLevel(target.access_level) == AccessLevel.GUEST:
            raise ValidationError("Нельзя передать владение гостю")

        now = datetime.now(UTC)
        await membership_repo.demote_owners_except(
            self._db,
            team_id=team_id,
            keep_membership_id=target.id,
            changed_at=now,
        )
        await membership_repo.update_access_level(
            self._db,
            membership=target,
            access_level=AccessLevel.OWNER.value,
            changed_at=now,
        )
        await team_repo.update_owner(self._db, team=team, owner_user_id=target_user.id)
        await self._db.commit()

        await self._notify.ownership_transferred(
            team_id=team_id,
            new_owner_user_id=target_user.id,
            former_owner_user_id=actor.user_id,
        )

        if self._realtime is not None:
            team = await team_repo.get_by_id(self._db, team_id=team_id)
            rt_event = ownership_transferred_event(
                team_id=team_id,
                team_name=team.name if team else "Команда",
                new_owner_user_id=target_user.id,
                former_owner_user_id=actor.user_id,
            )
            await self._realtime.publish_to_user(target_user.id, rt_event)
            await self._realtime.publish_to_user(actor.user_id, rt_event)
            await self._realtime.publish_to_team(team_id, rt_event)

        logger.info(
            "Передано владение командой",
            extra={
                "team_id": str(team_id),
                "new_owner_user_id": str(target_user.id),
                "former_owner_user_id": str(actor.user_id),
            },
        )
        return await self._leader.get_member(team_id=team_id, membership_id=target_membership_id)

    def _ensure_can_change_access(
        self,
        *,
        actor: Membership,
        target: Membership,
        new_level: AccessLevel,
    ) -> None:
        """Проверяет допустимость смены access_level."""
        if actor.id == target.id:
            raise PermissionDeniedError("Нельзя менять свой уровень доступа")

        target_level = AccessLevel(target.access_level)
        if target_level == AccessLevel.OWNER:
            raise PermissionDeniedError(
                "Нельзя менять уровень владельца — используйте передачу владения"
            )

        if new_level not in _ASSIGNABLE:
            raise ValidationError("Недопустимый уровень доступа")
