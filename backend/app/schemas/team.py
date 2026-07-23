"""Pydantic-схемы команды, ролей и использования тарифных лимитов."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class TeamCreate(BaseModel):
    """Создание новой команды."""

    name: str = Field(min_length=1, max_length=120)
    city: str | None = None
    type: str | None = None


class TeamUpdate(BaseModel):
    """Обновление настроек команды (сейчас — название)."""

    name: str | None = Field(default=None, min_length=1, max_length=120)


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


class TeamRoleCreate(BaseModel):
    """Создание кастомной функции команды."""

    name: str = Field(min_length=1, max_length=80)


class TeamRoleUpdate(BaseModel):
    """Обновление функции команды (только кастомные, поле name)."""

    name: str | None = Field(default=None, min_length=1, max_length=80)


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
    plan_status: str = "active"
    plan_valid_until: datetime | None = None
    limits: dict[str, int | None]
    features: dict[str, bool] = Field(default_factory=dict)
