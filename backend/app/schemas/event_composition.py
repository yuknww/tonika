"""Pydantic-схемы состава служения: ожидаемые функции, покрытие (явка), кандидаты на замену."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class CoverageAssignmentRead(BaseModel):
    """Назначение в сводке явки."""

    assignment_id: UUID
    membership_id: UUID
    display_name: str
    status: str
    comment: str | None = None
    role_ids: list[UUID] = Field(default_factory=list)
    role_names: list[str] = Field(default_factory=list)


class RoleCoverageRead(BaseModel):
    """Покрытие отдельной функции на событии: закрыта, когда confirmed ≥ required."""

    team_role_id: UUID
    name: str
    assigned_count: int
    confirmed_count: int
    required_count: int = 1
    is_closed: bool


class CoverageRead(BaseModel):
    """Сводка явки события: статусы, функции, кто не ответил."""

    event_id: UUID
    counts: dict[str, int]
    assignments: list[CoverageAssignmentRead] = Field(default_factory=list)
    roles: list[RoleCoverageRead] = Field(default_factory=list)
    unconfirmed: list[str] = Field(default_factory=list)


class SubstituteRead(BaseModel):
    """Кандидат на замену: свободен на событии и давно не служил."""

    membership_id: UUID
    display_name: str
    last_served_at: datetime | None = None
    role_names: list[str] = Field(default_factory=list)


class CompositionRoleRead(BaseModel):
    """Ожидаемая функция в составе служения."""

    team_role_id: UUID
    name: str
    required_count: int = 1


class EventCompositionRead(BaseModel):
    """Состав служения: дефолтный каталог или кастомный оверрайд."""

    event_id: UUID
    is_custom: bool
    roles: list[CompositionRoleRead] = Field(default_factory=list)


class CompositionRoleUpdate(BaseModel):
    """Элемент состава при PUT."""

    team_role_id: UUID
    required_count: int = Field(default=1, ge=1)


class EventCompositionUpdate(BaseModel):
    """Полная замена состава служения. Пустой список — сброс к дефолту."""

    roles: list[CompositionRoleUpdate] = Field(default_factory=list)
