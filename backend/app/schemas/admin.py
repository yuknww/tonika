"""Pydantic-схемы admin-панели: список аккаунтов, детали, выдача тарифа."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import SubscriptionPlan


class AdminTeamBrief(BaseModel):
    """Краткая информация о команде владельца для карточки аккаунта."""

    team_id: UUID
    name: str


class AdminAccountSummary(BaseModel):
    """Строка списка аккаунтов (владельцев) на admin-панели."""

    owner_user_id: UUID
    display_name: str
    avatar_url: str | None = None
    plan: str
    status: str
    valid_until: datetime | None = None
    team_count: int
    team_names: list[str]


class AdminAccountList(BaseModel):
    """Список аккаунтов с пагинацией."""

    items: list[AdminAccountSummary]
    total: int


class AdminAccountDetail(AdminAccountSummary):
    """Детали аккаунта: полный список команд владельца."""

    teams: list[AdminTeamBrief]


class AdminPlatformStats(BaseModel):
    """Сводка платформы для admin-панели."""

    users_total: int
    teams_total: int
    songs_total: int
    events_total: int


class AdminUserSummary(BaseModel):
    """Строка списка зарегистрированных пользователей."""

    user_id: UUID
    display_name: str
    avatar_url: str | None = None
    membership_count: int
    created_at: datetime


class AdminUserList(BaseModel):
    """Список пользователей платформы."""

    items: list[AdminUserSummary]
    total: int


class AdminGrantPlanRequest(BaseModel):
    """Запрос ручной выдачи тарифа владельцу аккаунта на срок."""

    # Enum, а не `str`: неизвестное значение отдаёт 422 уже на границе Pydantic,
    # без похода в сервис (там же остаётся defense-in-depth проверка).
    plan: SubscriptionPlan
    # Срок в днях от текущего момента; None — без ограничения (или сразу для free).
    days: int | None = Field(default=None, ge=1, le=3650)
