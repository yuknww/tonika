"""Pydantic-схемы приглашений в команду."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class InviteCreate(BaseModel):
    """Создание приглашения в команду."""

    access_level: str = "member"
    suggested_team_role_id: UUID | None = None
    is_multi_use: bool = True
    expires_at: datetime | None = None
    email: str | None = None


class InviteRead(BaseModel):
    """Представление созданного приглашения."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    token: str
    access_level: str
    suggested_team_role_id: UUID | None = None
    is_multi_use: bool
    expires_at: datetime | None = None
    created_at: datetime


class InviteTeamBrief(BaseModel):
    """Краткая информация о команде в превью приглашения."""

    name: str
    city: str | None = None


class InviteRoleBrief(BaseModel):
    """Предлагаемая функция команды в превью приглашения."""

    id: UUID
    name: str


class InvitePreviewRead(BaseModel):
    """Публичное превью приглашения по токену (до принятия)."""

    team: InviteTeamBrief
    suggested_access_level: str
    suggested_team_role: InviteRoleBrief | None = None
    invited_by: str | None = None


class MembershipRead(BaseModel):
    """Членство пользователя в команде после принятия приглашения."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    team_id: UUID
    user_id: UUID
    access_level: str
    is_active: bool
    joined_at: datetime
