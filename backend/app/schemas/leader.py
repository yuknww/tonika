"""Pydantic-схемы экрана лидера: участники, явка, замены, главный экран."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.event import EventRead


class MemberRoleRead(BaseModel):
    """Функция участника с метаданными доступности."""

    team_role_id: UUID
    name: str
    kind: str
    can_substitute: bool
    is_available: bool


class MemberRoleUpdate(BaseModel):
    """Элемент списка функций при PATCH участника."""

    team_role_id: UUID
    kind: str = "primary"
    can_substitute: bool = False
    is_available: bool = True


class MemberRolesUpdate(BaseModel):
    """Полная замена функций участника в команде."""

    roles: list[MemberRoleUpdate] = Field(default_factory=list)


class MemberAccessUpdate(BaseModel):
    """Смена access_level участника (owner)."""

    access_level: str


class TransferOwnershipRequest(BaseModel):
    """Передача владения командой другому участнику."""

    membership_id: UUID


class MemberRead(BaseModel):
    """Участник команды с функциями и датой последнего служения."""

    membership_id: UUID
    user_id: UUID
    display_name: str
    avatar_url: str | None = None
    access_level: str
    is_active: bool
    last_served_at: datetime | None = None
    roles: list[MemberRoleRead] = Field(default_factory=list)


class CoverageAssignmentRead(BaseModel):
    """Назначение в сводке явки."""

    assignment_id: UUID
    membership_id: UUID
    display_name: str
    status: str
    comment: str | None = None
    role_names: list[str] = Field(default_factory=list)


class RoleCoverageRead(BaseModel):
    """Покрытие отдельной функции на событии."""

    team_role_id: UUID
    name: str
    assigned_count: int
    confirmed_count: int
    is_closed: bool


class CoverageRead(BaseModel):
    """Сводка явки события: статусы, функции, кто не ответил."""

    event_id: UUID
    counts: dict[str, int]
    assignments: list[CoverageAssignmentRead] = Field(default_factory=list)
    roles: list[RoleCoverageRead] = Field(default_factory=list)
    unconfirmed: list[str] = Field(default_factory=list)


class SubstituteRead(BaseModel):
    """Кандидат на замену."""

    membership_id: UUID
    display_name: str
    last_served_at: datetime | None = None
    role_names: list[str] = Field(default_factory=list)


class LeaderHomeRead(BaseModel):
    """Главный экран лидера: ближайшее событие и сводка явки."""

    event: EventRead | None = None
    coverage: CoverageRead | None = None
