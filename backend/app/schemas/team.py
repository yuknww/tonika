"""Pydantic-схемы команды, ролей и использования тарифных лимитов."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class TeamCreate(BaseModel):
    """Создание новой команды."""

    name: str = Field(min_length=1, max_length=120)
    city: str | None = None
    type: str | None = None


class TeamRead(BaseModel):
    """Полное представление команды."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    city: str | None = None
    type: str | None = None
    created_at: datetime


class TeamSummary(BaseModel):
    """Элемент списка GET /teams."""

    id: UUID
    name: str
    city: str | None = None
    access_level: str


class TeamRoleRead(BaseModel):
    """Функция команды (team_role)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    is_default: bool
    sort_order: int


class UsageRead(BaseModel):
    """Счётчики использования и лимиты тарифного плана команды."""

    model_config = ConfigDict(from_attributes=True)

    song_count: int
    member_count: int
    storage_bytes: int
    moderator_count: int = 0
    plan: str
    limits: dict[str, int | None]
