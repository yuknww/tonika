"""Сервис команд: создание, список, настройки, функции команды (team_role) и счётчики использования.

Наружу отдаёт только Pydantic-схемы `app.schemas.team`; границы транзакций — здесь.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import PLAN_FEATURES, PLAN_LIMITS
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.models.enums import AccessLevel, SubscriptionPlan
from app.models.user import User
from app.repositories import membership_repo, team_repo, user_repo
from app.schemas.team import (
    TeamCreate,
    TeamRead,
    TeamRoleCreate,
    TeamRoleRead,
    TeamRoleUpdate,
    TeamSummary,
    TeamUpdate,
    UsageRead,
)
from app.services import billing_service

logger = logging.getLogger(__name__)


class TeamService:
    """Бизнес-логика управления командами."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def create_team(self, *, owner: User, payload: TeamCreate) -> TeamRead:
        """Создаёт команду, назначает владельца и инициализирует счётчики.

        Все операции выполняются в одной транзакции.
        """
        # Лимит числа команд на владельца (max_teams), учитывая создаваемую.
        await billing_service.check_team_limit(self._db, owner_user_id=owner.id, increment=1)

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
        return TeamRead.model_validate(team)

    async def list_teams(self, *, user: User) -> list[TeamSummary]:
        """Возвращает активные команды пользователя с его уровнем доступа."""
        rows = await team_repo.list_for_user(self._db, user_id=user.id)
        return [
            TeamSummary(id=team.id, name=team.name, city=team.city, access_level=access_level)
            for team, access_level, _changed_at in rows
        ]

    async def get_team(self, *, team_id: uuid.UUID) -> TeamRead:
        """Возвращает команду по идентификатору.

        Raises:
            NotFoundError: команда не найдена.
        """
        team = await team_repo.get_by_id(self._db, team_id=team_id)
        if team is None:
            raise NotFoundError("Команда не найдена")
        return TeamRead.model_validate(team)

    async def update_team(self, *, team_id: uuid.UUID, payload: TeamUpdate) -> TeamRead:
        """Обновляет настройки команды (название).

        Raises:
            NotFoundError: команда не найдена.
            ValidationError: пустое тело или пустое название.
        """
        if payload.name is None:
            raise ValidationError("Укажите название команды")

        name = team_repo.normalize_role_name(payload.name)
        if not name:
            raise ValidationError("Укажите название команды")

        team = await team_repo.get_by_id(self._db, team_id=team_id)
        if team is None:
            raise NotFoundError("Команда не найдена")

        team = await team_repo.update_team_name(self._db, team=team, name=name)
        await self._db.commit()
        await self._db.refresh(team)

        logger.info(
            "Команда обновлена",
            extra={"team_id": str(team_id), "team_name": team.name},
        )
        return TeamRead.model_validate(team)

    async def list_roles(self, *, team_id: uuid.UUID) -> list[TeamRoleRead]:
        """Возвращает активные функции команды (team_role), упорядоченные по имени."""
        roles = await team_repo.list_roles(self._db, team_id=team_id)
        return [TeamRoleRead.model_validate(role) for role in roles]

    async def create_role(self, *, team_id: uuid.UUID, payload: TeamRoleCreate) -> TeamRoleRead:
        """Добавляет кастомную функцию команды.

        Raises:
            PermissionDeniedError: фича недоступна на тарифе.
            ConflictError: активная функция с таким именем уже есть.
        """
        await billing_service.require_feature(self._db, team_id=team_id, feature="custom_roles")

        name = team_repo.normalize_role_name(payload.name)
        if not name:
            raise ValidationError("Укажите название функции")

        existing = await team_repo.get_active_role_by_name(self._db, team_id=team_id, name=name)
        if existing is not None:
            raise ConflictError("Функция с таким названием уже есть")

        role = await team_repo.create_role(self._db, team_id=team_id, name=name, is_default=False)
        await self._db.commit()
        await self._db.refresh(role)

        logger.info(
            "Создана функция команды",
            extra={"team_id": str(team_id), "role_id": str(role.id), "role_name": role.name},
        )
        return TeamRoleRead.model_validate(role)

    async def update_role(
        self,
        *,
        team_id: uuid.UUID,
        role_id: uuid.UUID,
        payload: TeamRoleUpdate,
    ) -> TeamRoleRead:
        """Переименовывает кастомную функцию команды.

        Raises:
            NotFoundError: функция не найдена или архивирована.
            ValidationError: переименование стандартной функции или пустое имя.
            ConflictError: дубликат имени.
        """
        await billing_service.require_feature(self._db, team_id=team_id, feature="custom_roles")

        if payload.name is None:
            raise ValidationError("Укажите новое название")

        role = await team_repo.get_active_role(self._db, team_id=team_id, role_id=role_id)
        if role is None:
            raise NotFoundError("Функция не найдена")

        if role.is_default:
            raise ValidationError("Стандартную функцию нельзя переименовать")

        name = team_repo.normalize_role_name(payload.name)
        if not name:
            raise ValidationError("Укажите название функции")

        if name != role.name:
            existing = await team_repo.get_active_role_by_name(self._db, team_id=team_id, name=name)
            if existing is not None:
                raise ConflictError("Функция с таким названием уже есть")

        role = await team_repo.update_role_name(self._db, role=role, name=name)
        await self._db.commit()
        await self._db.refresh(role)

        logger.info(
            "Обновлена функция команды",
            extra={"team_id": str(team_id), "role_id": str(role.id), "role_name": role.name},
        )
        return TeamRoleRead.model_validate(role)

    async def archive_role(self, *, team_id: uuid.UUID, role_id: uuid.UUID) -> None:
        """Архивирует функцию команды (убирает из каталога, история сохраняется).

        Raises:
            NotFoundError: функция не найдена или уже архивирована.
        """
        await billing_service.require_feature(self._db, team_id=team_id, feature="custom_roles")

        role = await team_repo.get_active_role(self._db, team_id=team_id, role_id=role_id)
        if role is None:
            raise NotFoundError("Функция не найдена")

        await team_repo.archive_role(
            self._db,
            role=role,
            archived_at=datetime.now(UTC),
        )
        await self._db.commit()

        member_count, assignment_count = await team_repo.count_role_usage(
            self._db, team_id=team_id, role_id=role_id
        )
        logger.info(
            "Архивирована функция команды",
            extra={
                "team_id": str(team_id),
                "role_id": str(role_id),
                "member_count": member_count,
                "assignment_count": assignment_count,
            },
        )

    async def get_usage(self, *, team_id: uuid.UUID) -> UsageRead:
        """Возвращает счётчики использования и лимиты тарифа команды.

        Raises:
            NotFoundError: счётчики не найдены (команда не существует).
        """
        usage = await team_repo.get_usage(self._db, team_id=team_id)
        if usage is None:
            raise NotFoundError("Данные использования команды не найдены")

        subscription = await billing_service.get_team_subscription(self._db, team_id=team_id)
        plan = subscription.plan
        limits = PLAN_LIMITS[plan]
        plan_features = PLAN_FEATURES.get(plan, PLAN_FEATURES["free"])
        features: dict[str, bool] = {}
        for feature in plan_features:
            features[feature] = await billing_service.feature_enabled(
                self._db,
                team_id=team_id,
                feature=feature,
            )
        moderator_count = await membership_repo.count_by_access_level(
            self._db,
            team_id=team_id,
            access_level=AccessLevel.LEADER,
        )

        return UsageRead(
            song_count=usage.song_count,
            member_count=usage.member_count,
            storage_bytes=usage.storage_bytes,
            moderator_count=moderator_count,
            plan=plan,
            plan_status=subscription.status,
            plan_valid_until=subscription.valid_until,
            limits=limits,
            features=features,
        )
