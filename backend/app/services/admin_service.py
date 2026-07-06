"""Сервис admin-панели: список аккаунтов (владельцев) и выдача тарифа.

Межкомандный инструмент платформенного админа (см. docs/architecture/admin.md).
Права проверяются зависимостью `require_platform_admin`, не здесь.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, ValidationError
from app.models.enums import SubscriptionPlan
from app.repositories import admin_repo
from app.services import billing_service

_MAX_TEAM_NAMES_IN_SUMMARY = 3


@dataclass
class AccountSummaryData:
    """Данные строки списка аккаунтов."""

    owner_user_id: uuid.UUID
    display_name: str
    avatar_url: str | None
    plan: str
    status: str
    valid_until: datetime | None
    team_count: int
    team_names: list[str]


@dataclass
class AccountDetailData(AccountSummaryData):
    """Данные детальной карточки аккаунта: полный список команд."""

    teams: list[tuple[uuid.UUID, str]]


@dataclass
class PlatformStatsData:
    """Агрегированные счётчики платформы."""

    users_total: int
    teams_total: int
    songs_total: int
    events_total: int


@dataclass
class UserSummaryData:
    """Строка списка зарегистрированных пользователей."""

    user_id: uuid.UUID
    display_name: str
    avatar_url: str | None
    membership_count: int
    created_at: datetime


class AdminService:
    """Бизнес-логика admin-панели для платформенного админа."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def list_accounts(self, *, search: str | None = None) -> list[AccountSummaryData]:
        """Возвращает владельцев аккаунтов с их подпиской, отфильтрованных по имени."""
        rows = await admin_repo.list_owners(self._db, search=search)
        owner_ids = [user.id for user, _subscription in rows]
        teams_by_owner = await admin_repo.list_teams_grouped_by_owner(self._db, owner_ids=owner_ids)

        summaries: list[AccountSummaryData] = []
        for user, subscription in rows:
            teams = teams_by_owner.get(user.id, [])
            info = billing_service.effective_subscription_info(
                plan=subscription.plan if subscription else SubscriptionPlan.FREE,
                status=subscription.status if subscription else "active",
                valid_until=subscription.valid_until if subscription else None,
            )
            summaries.append(
                AccountSummaryData(
                    owner_user_id=user.id,
                    display_name=user.display_name,
                    avatar_url=user.avatar_url,
                    plan=info.plan,
                    status=info.status,
                    valid_until=info.valid_until,
                    team_count=len(teams),
                    team_names=[name for _id, name in teams[:_MAX_TEAM_NAMES_IN_SUMMARY]],
                )
            )
        return summaries

    async def get_account(self, *, owner_user_id: uuid.UUID) -> AccountDetailData:
        """Возвращает детали аккаунта: подписку и полный список команд."""
        row = await admin_repo.get_owner_with_subscription(self._db, owner_user_id=owner_user_id)
        if row is None:
            raise NotFoundError("Аккаунт не найден")
        user, subscription = row

        teams = await admin_repo.list_teams_by_owner(self._db, owner_user_id=owner_user_id)
        team_pairs = [(team.id, team.name) for team in teams]
        info = billing_service.effective_subscription_info(
            plan=subscription.plan if subscription else SubscriptionPlan.FREE,
            status=subscription.status if subscription else "active",
            valid_until=subscription.valid_until if subscription else None,
        )
        return AccountDetailData(
            owner_user_id=user.id,
            display_name=user.display_name,
            avatar_url=user.avatar_url,
            plan=info.plan,
            status=info.status,
            valid_until=info.valid_until,
            team_count=len(team_pairs),
            team_names=[name for _id, name in team_pairs[:_MAX_TEAM_NAMES_IN_SUMMARY]],
            teams=team_pairs,
        )

    async def grant_plan(
        self,
        *,
        owner_user_id: uuid.UUID,
        plan: str,
        days: int | None,
        granted_by: uuid.UUID,
    ) -> AccountDetailData:
        """Выдаёт владельцу тариф на срок (или без срока, если `days` не задан).

        `granted_by` — id платформенного админа, выполнившего действие (для лога;
        отдельной таблицы аудита в MVP нет, см. `docs/architecture/admin.md`).
        """
        if plan not in {p.value for p in SubscriptionPlan}:
            raise ValidationError(f"Неизвестный тариф: {plan}")

        row = await admin_repo.get_owner_with_subscription(self._db, owner_user_id=owner_user_id)
        if row is None:
            raise NotFoundError("Аккаунт не найден")

        # У free нет срока действия, даже если фронт по ошибке передал `days`.
        valid_until = (
            datetime.now(UTC) + timedelta(days=days)
            if days and plan != SubscriptionPlan.FREE
            else None
        )
        await billing_service.grant_plan(
            self._db,
            owner_user_id=owner_user_id,
            plan=plan,
            valid_until=valid_until,
            granted_by=granted_by,
        )
        return await self.get_account(owner_user_id=owner_user_id)

    async def get_platform_stats(self) -> PlatformStatsData:
        """Возвращает сводные счётчики платформы для admin-панели."""
        return PlatformStatsData(
            users_total=await admin_repo.count_real_users(self._db),
            teams_total=await admin_repo.count_teams(self._db),
            songs_total=await admin_repo.count_songs(self._db),
            events_total=await admin_repo.count_events(self._db),
        )

    async def list_users(self, *, search: str | None = None) -> list[UserSummaryData]:
        """Возвращает список реальных пользователей с числом команд."""
        rows = await admin_repo.list_real_users(self._db, search=search)
        return [
            UserSummaryData(
                user_id=user.id,
                display_name=user.display_name,
                avatar_url=user.avatar_url,
                membership_count=membership_count,
                created_at=user.created_at,
            )
            for user, membership_count in rows
        ]
