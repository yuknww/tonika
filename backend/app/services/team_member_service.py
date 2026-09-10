"""Сервис участников команды: список, карточка, функции (team_role), удаление.

Доменный сервис членства (`Membership`). Смена `access_level` и передача владения — в
`member_access_service`, состав и явка на служении — в `event_composition_service`.
Правила «кто кого может» — `member_policy`. Realtime-события об изменении ролей и удалении
публикуются отсюда (опциональный `realtime` в конструкторе).
"""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, ValidationError
from app.models.enums import MembershipRoleKind
from app.models.membership import Membership
from app.models.user import User
from app.realtime.builders import (
    membership_removed_event,
    membership_roles_changed_event,
)
from app.realtime.publisher import RealtimePublisher
from app.repositories import membership_repo, team_repo
from app.schemas.member import MemberRead, MemberRoleRead, MemberRolesUpdate
from app.services import member_policy

logger = logging.getLogger(__name__)

# Нормализованная строка функции участника: (team_role_id, kind, can_substitute, is_available).
_RoleRow = tuple[uuid.UUID, str, bool, bool]


class TeamMemberService:
    """Участники команды и их функции."""

    def __init__(self, db: AsyncSession, realtime: RealtimePublisher | None = None) -> None:
        self._db = db
        self._realtime = realtime

    async def roles_by_membership(
        self, *, team_id: uuid.UUID
    ) -> dict[uuid.UUID, list[MemberRoleRead]]:
        """Функции всех участников команды, сгруппированные по членству."""
        rows = await membership_repo.list_member_roles(self._db, team_id=team_id)
        result: dict[uuid.UUID, list[MemberRoleRead]] = {}
        for membership_id, team_role_id, name, kind, can_sub, is_avail in rows:
            result.setdefault(membership_id, []).append(
                MemberRoleRead(
                    team_role_id=team_role_id,
                    name=name,
                    kind=kind,
                    can_substitute=can_sub,
                    is_available=is_avail,
                )
            )
        return result

    @staticmethod
    def member_read(membership: Membership, user: User, roles: list[MemberRoleRead]) -> MemberRead:
        """Карточка участника из членства, пользователя и его функций."""
        return MemberRead(
            membership_id=membership.id,
            user_id=user.id,
            display_name=user.display_name,
            avatar_url=user.avatar_url,
            access_level=membership.access_level,
            is_active=membership.is_active,
            last_served_at=membership.last_served_at,
            roles=roles,
        )

    async def list_members(self, *, team_id: uuid.UUID) -> list[MemberRead]:
        """Возвращает участников команды с функциями и last_served_at."""
        members = await membership_repo.list_members(self._db, team_id=team_id)
        roles_map = await self.roles_by_membership(team_id=team_id)
        return [self.member_read(m, u, roles_map.get(m.id, [])) for m, u in members]

    async def get_member(self, *, team_id: uuid.UUID, membership_id: uuid.UUID) -> MemberRead:
        """Возвращает одного участника команды.

        Raises:
            NotFoundError: участник не найден в этой команде.
        """
        membership, user = await self._require_member(team_id=team_id, membership_id=membership_id)
        roles_map = await self.roles_by_membership(team_id=team_id)
        return self.member_read(membership, user, roles_map.get(membership.id, []))

    async def update_member_roles(
        self,
        *,
        team_id: uuid.UUID,
        membership_id: uuid.UUID,
        body: MemberRolesUpdate,
        actor: Membership,
    ) -> MemberRead:
        """Заменяет функции участника. Self-service или leader+ (с ограничениями).

        Raises:
            NotFoundError: участник не найден в команде.
            PermissionDeniedError: нет прав редактировать этого участника.
            ValidationError: некорректные team_role_id или kind.
        """
        target, _user = await self._require_member(team_id=team_id, membership_id=membership_id)
        member_policy.ensure_can_edit_member_roles(actor=actor, target=target)
        role_rows = await self._validate_role_updates(team_id=team_id, body=body)

        await membership_repo.replace_membership_roles(
            self._db, membership_id=membership_id, roles=role_rows
        )
        await self._db.commit()

        if self._realtime is not None:
            rt_event = membership_roles_changed_event(
                team_id=team_id,
                membership_id=membership_id,
                user_id=target.user_id,
                team_name=await self._team_name(team_id),
                actor_user_id=actor.user_id if actor.user_id != target.user_id else None,
            )
            await self._realtime.publish_to_user(target.user_id, rt_event)
            if actor.user_id != target.user_id:
                # Из бродкаста исключаем адресата: он уже получил личный конверт,
                # иначе увидел бы один и тот же тост дважды. Автору изменения тост
                # гасит фронт по `actor_user_id`.
                await self._realtime.publish_to_team(
                    team_id, rt_event, exclude_user_id=target.user_id
                )

        return await self.get_member(team_id=team_id, membership_id=membership_id)

    async def remove_member(
        self,
        *,
        team_id: uuid.UUID,
        membership_id: uuid.UUID,
        actor: Membership,
    ) -> None:
        """Удаляет участника из команды (hard delete).

        Self-leave: member/song_editor могут удалить только себя.
        Leader+: удаление других по матрице прав (см. permissions.md).

        Raises:
            NotFoundError: участник не найден в команде.
            PermissionDeniedError: нет прав удалить этого участника.
        """
        target, user = await self._require_member(team_id=team_id, membership_id=membership_id)
        member_policy.ensure_can_remove_member(actor=actor, target=target)

        usage = await team_repo.get_usage(self._db, team_id=team_id)
        if usage is not None and usage.member_count > 0:
            usage.member_count -= 1

        await membership_repo.delete_membership(self._db, membership=target)
        await self._db.commit()

        if self._realtime is not None:
            rt_event = membership_removed_event(
                team_id=team_id,
                membership_id=membership_id,
                user_id=user.id,
                member_name=user.display_name,
                team_name=await self._team_name(team_id),
                actor_user_id=actor.user_id if actor.user_id != user.id else None,
            )
            await self._realtime.publish_to_user(user.id, rt_event)
            # Как и в остальных membership-событиях, из бродкаста исключаем адресата:
            # личный конверт он уже получил. Снимок команд у него к этому моменту и так
            # обновлён (`_sync_team_snapshot` на первом конверте), но полагаться на порядок
            # доставки незачем. Автор удаления событие получает — тост ему гасит фронт по
            # `actor_user_id`, а инвалидация списка участников нужна и ему.
            await self._realtime.publish_to_team(team_id, rt_event, exclude_user_id=user.id)

        logger.info(
            "Участник удалён из команды",
            extra={
                "team_id": str(team_id),
                "membership_id": str(membership_id),
                "user_id": str(user.id),
                "actor_membership_id": str(actor.id),
            },
        )

    async def _require_member(
        self, *, team_id: uuid.UUID, membership_id: uuid.UUID
    ) -> tuple[Membership, User]:
        row = await membership_repo.get_member_with_user(self._db, membership_id=membership_id)
        if row is None or row[0].team_id != team_id:
            raise NotFoundError("Участник не найден в этой команде")
        return row

    async def _team_name(self, team_id: uuid.UUID) -> str:
        """Название команды для текста realtime-события."""
        team = await team_repo.get_by_id(self._db, team_id=team_id)
        return team.name if team else "Команда"

    async def _validate_role_updates(
        self, *, team_id: uuid.UUID, body: MemberRolesUpdate
    ) -> list[_RoleRow]:
        """Проверяет team_role_id и kind; возвращает нормализованный список.

        Если основная функция не указана явно, ею становится первая в списке.
        """
        team_roles = await team_repo.list_roles(self._db, team_id=team_id)
        valid_ids = {role.id for role in team_roles}
        allowed_kinds = {MembershipRoleKind.PRIMARY, MembershipRoleKind.SECONDARY}
        seen: set[uuid.UUID] = set()
        normalized: list[_RoleRow] = []

        for item in body.roles:
            if item.team_role_id in seen:
                raise ValidationError("Дублирующаяся функция в списке")
            seen.add(item.team_role_id)
            if item.team_role_id not in valid_ids:
                raise ValidationError("Функция не принадлежит этой команде")
            if item.kind not in allowed_kinds:
                raise ValidationError("Недопустимый тип функции (kind)")
            normalized.append(
                (item.team_role_id, item.kind, item.can_substitute, item.is_available)
            )

        primary_count = sum(1 for row in normalized if row[1] == MembershipRoleKind.PRIMARY)
        if primary_count > 1:
            raise ValidationError("Может быть только одна основная функция")
        if normalized and primary_count == 0:
            first = normalized[0]
            normalized[0] = (first[0], MembershipRoleKind.PRIMARY, first[2], first[3])

        return normalized
