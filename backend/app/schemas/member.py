"""Pydantic-схемы участников команды: карточка, функции (team_role), смена доступа, владение."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import AccessLevel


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

    access_level: AccessLevel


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
