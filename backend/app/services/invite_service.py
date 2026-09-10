"""Сервис приглашений: создание, просмотр, отзыв и принятие приглашений в команду.

Наружу отдаёт только Pydantic-схемы `app.schemas.invite`. Событие «новый участник» уходит
в realtime отсюда: по нему SSE-подписчик обновляет снимок команд пользователя.
"""

from __future__ import annotations

import logging
import secrets
import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError
from app.core.logging import swallow_side_effect
from app.models.enums import MembershipRoleKind
from app.models.membership import MembershipRole
from app.models.team import TeamRole
from app.models.user import User
from app.realtime.builders import membership_joined_event
from app.realtime.publisher import RealtimePublisher
from app.repositories import invite_repo, membership_repo, team_repo, user_repo
from app.schemas.invite import (
    InviteCreate,
    InvitePreviewRead,
    InviteRead,
    InviteRoleBrief,
    InviteTeamBrief,
    MembershipRead,
)
from app.services import billing

logger = logging.getLogger(__name__)


class InviteService:
    """Бизнес-логика приглашений в команду."""

    def __init__(self, db: AsyncSession, realtime: RealtimePublisher | None = None) -> None:
        self._db = db
        self._realtime = realtime

    async def create_invite(
        self,
        *,
        team_id: uuid.UUID,
        creator: User,
        payload: InviteCreate,
    ) -> InviteRead:
        """Создаёт приглашение со случайным токеном."""
        token = secrets.token_urlsafe(32)[:64]
        invite = await invite_repo.create(
            self._db,
            team_id=team_id,
            token=token,
            access_level=payload.access_level,
            suggested_team_role_id=payload.suggested_team_role_id,
            email=payload.email,
            is_multi_use=payload.is_multi_use,
            expires_at=payload.expires_at,
            created_by=creator.id,
        )
        await self._db.commit()
        await self._db.refresh(invite)
        return InviteRead.model_validate(invite)

    async def list_invites(self, *, team_id: uuid.UUID) -> list[InviteRead]:
        """Возвращает активные приглашения команды."""
        invites = await invite_repo.list_active(self._db, team_id=team_id)
        return [InviteRead.model_validate(invite) for invite in invites]

    async def revoke(self, *, team_id: uuid.UUID, invite_id: uuid.UUID) -> None:
        """Отзывает приглашение.

        Raises:
            NotFoundError: приглашение не найдено или не принадлежит команде.
        """
        inv = await invite_repo.get_by_id(self._db, invite_id=invite_id)
        if inv is None or inv.team_id != team_id:
            raise NotFoundError("Приглашение не найдено")
        await invite_repo.delete(self._db, invite=inv)
        await self._db.commit()

    async def preview(self, *, token: str) -> InvitePreviewRead:
        """Возвращает публичную информацию о приглашении по токену.

        Raises:
            NotFoundError: приглашение не найдено.
        """
        inv = await invite_repo.get_by_token(self._db, token=token)
        if inv is None:
            raise NotFoundError("Приглашение не найдено")

        team = await team_repo.get_by_id(self._db, team_id=inv.team_id)
        if team is None:
            raise NotFoundError("Команда приглашения не найдена")

        role: TeamRole | None = None
        if inv.suggested_team_role_id is not None:
            role = await team_repo.get_role(
                self._db,
                team_id=inv.team_id,
                role_id=inv.suggested_team_role_id,
            )

        invited_by: str | None = None
        if inv.created_by is not None:
            creator = await user_repo.get_by_id(self._db, user_id=inv.created_by)
            if creator is not None:
                invited_by = creator.display_name

        return InvitePreviewRead(
            team=InviteTeamBrief(name=team.name, city=team.city),
            suggested_access_level=inv.access_level,
            suggested_team_role=(
                InviteRoleBrief(id=role.id, name=role.name) if role is not None else None
            ),
            invited_by=invited_by,
        )

    async def accept(self, *, token: str, user: User) -> MembershipRead:
        """Принимает приглашение и создаёт (или восстанавливает) членство.

        Выполняется в одной транзакции.

        Raises:
            NotFoundError: приглашение не найдено.
            ConflictError: срок истёк, уже использовано или пользователь уже в команде.
        """
        inv = await invite_repo.get_by_token(self._db, token=token)
        if inv is None:
            raise NotFoundError("Приглашение не найдено")

        now = datetime.now(UTC)

        if inv.expires_at is not None and now > inv.expires_at:
            raise ConflictError("Срок приглашения истёк")

        if not inv.is_multi_use and inv.accepted_at is not None:
            raise ConflictError("Приглашение уже использовано")

        existing = await membership_repo.get_by_user_team(
            self._db,
            user_id=user.id,
            team_id=inv.team_id,
        )

        if existing is not None and existing.is_active:
            raise ConflictError("Вы уже состоите в этой команде")

        # Лимит участников тарифа (анти-абуз): проверяем перед добавлением нового.
        await billing.check_limit(
            self._db,
            team_id=inv.team_id,
            resource="max_members",
            increment=1,
        )

        if existing is not None and not existing.is_active:
            existing.is_active = True
            membership = existing
        else:
            membership = await membership_repo.create(
                self._db,
                user_id=user.id,
                team_id=inv.team_id,
                access_level=inv.access_level,
            )

        if inv.suggested_team_role_id is not None:
            await self._ensure_membership_role(
                membership_id=membership.id,
                team_role_id=inv.suggested_team_role_id,
            )

        # Восстановленное или новое членство — в обоих случаях участников стало больше.
        usage = await team_repo.get_usage(self._db, team_id=inv.team_id)
        if usage is not None:
            usage.member_count += 1

        if not inv.is_multi_use:
            inv.accepted_by = user.id
            inv.accepted_at = now

        await self._db.commit()
        await self._db.refresh(membership)

        logger.info(
            "Приглашение принято",
            extra={"team_id": str(inv.team_id), "user_id": str(user.id)},
        )

        if self._realtime is not None:
            with swallow_side_effect(
                logger,
                "Не удалось опубликовать событие о вступлении в команду",
                team_id=str(inv.team_id),
                user_id=str(user.id),
            ):
                team = await team_repo.get_by_id(self._db, team_id=inv.team_id)
                rt_event = membership_joined_event(
                    team_id=inv.team_id,
                    membership_id=membership.id,
                    user_id=user.id,
                    member_name=user.display_name,
                    team_name=team.name if team else "Команда",
                )
                await self._realtime.publish_to_user(user.id, rt_event)
                await self._realtime.publish_to_team(inv.team_id, rt_event, exclude_user_id=user.id)

        return MembershipRead.model_validate(membership)

    async def _ensure_membership_role(
        self,
        *,
        membership_id: uuid.UUID,
        team_role_id: uuid.UUID,
    ) -> None:
        """Добавляет функцию участнику, если она ещё не назначена."""
        result = await self._db.execute(
            select(MembershipRole).where(
                MembershipRole.membership_id == membership_id,
                MembershipRole.team_role_id == team_role_id,
            )
        )
        if result.scalar_one_or_none() is None:
            self._db.add(
                MembershipRole(
                    membership_id=membership_id,
                    team_role_id=team_role_id,
                    kind=MembershipRoleKind.PRIMARY,
                )
            )
            await self._db.flush()
