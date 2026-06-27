"""Сервис команд: создание, список, детали и счётчики использования."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import PLAN_LIMITS
from app.core.errors import NotFoundError
from app.models.enums import AccessLevel, SubscriptionPlan
from app.models.team import Team, TeamRole
from app.models.user import User
from app.repositories import membership_repo, team_repo, user_repo
from app.schemas.team import TeamCreate
from app.services import billing_service

logger = logging.getLogger(__name__)


@dataclass
class UsageData:
    """Счётчики использования команды с лимитами тарифного плана."""

    song_count: int
    member_count: int
    storage_bytes: int
    moderator_count: int
    plan: str
    limits: dict[str, int | None]


class TeamService:
    """Бизнес-логика управления командами."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def create_team(self, *, owner: User, payload: TeamCreate) -> Team:
        """Создаёт команду, назначает владельца и инициализирует счётчики.

        Все операции выполняются в одной транзакции.
        """
        # Идемпотентно создаём подписку владельца, если её ещё нет
        existing_sub = await user_repo.get_subscription_by_owner(self._db, owner_user_id=owner.id)
        if existing_sub is None:
            await user_repo.create_subscription(
                self._db,
                owner_user_id=owner.id,
                plan=SubscriptionPlan.FREE,
            )

        team = await team_repo.create_team(
            self._db,
            name=payload.name,
            city=payload.city,
            type_=payload.type,
            owner_user_id=owner.id,
        )

        await membership_repo.create(
            self._db,
            user_id=owner.id,
            team_id=team.id,
            access_level=AccessLevel.OWNER,
        )

        await team_repo.create_default_roles(self._db, team_id=team.id)
        await team_repo.create_usage(self._db, team_id=team.id, member_count=1)

        await self._db.commit()
        await self._db.refresh(team)

        logger.info(
            "Команда создана",
            extra={"team_id": str(team.id), "user_id": str(owner.id)},
        )
        return team

    async def list_teams(self, *, user: User) -> list[tuple[Team, str]]:
        """Возвращает активные команды пользователя с его уровнем доступа."""
        rows = await team_repo.list_for_user(self._db, user_id=user.id)
        return [(team, access_level) for team, access_level, _changed_at in rows]

    async def get_team(self, *, team_id: uuid.UUID) -> Team:
        """Возвращает команду по идентификатору.

        Raises:
            NotFoundError: команда не найдена.
        """
        team = await team_repo.get_by_id(self._db, team_id=team_id)
        if team is None:
            raise NotFoundError("Команда не найдена")
        return team

    async def list_roles(self, *, team_id: uuid.UUID) -> list[TeamRole]:
        """Возвращает активные функции команды (team_role), упорядоченные по `sort_order`."""
        return await team_repo.list_roles(self._db, team_id=team_id)

    async def get_usage(self, *, team_id: uuid.UUID) -> UsageData:
        """Возвращает счётчики использования и лимиты тарифа команды.

        Raises:
            NotFoundError: счётчики не найдены (команда не существует).
        """
        usage = await team_repo.get_usage(self._db, team_id=team_id)
        if usage is None:
            raise NotFoundError("Данные использования команды не найдены")

        plan = await billing_service.get_team_plan(self._db, team_id=team_id)
        limits = PLAN_LIMITS[plan]
        moderator_count = await membership_repo.count_by_access_level(
            self._db,
            team_id=team_id,
            access_level=AccessLevel.LEADER,
        )

        return UsageData(
            song_count=usage.song_count,
            member_count=usage.member_count,
            storage_bytes=usage.storage_bytes,
            moderator_count=moderator_count,
            plan=plan,
            limits=limits,
        )
