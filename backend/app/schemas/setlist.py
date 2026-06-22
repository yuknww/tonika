"""Pydantic-схемы сет-листа и его позиций."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class SetlistItemCreate(BaseModel):
    """Добавление песни в сет-лист (позиция назначается автоматически в конец)."""

    song_id: UUID
    key: str | None = Field(default=None, max_length=10)
    bpm: int | None = Field(default=None, ge=20, le=400)
    leader_membership_id: UUID | None = None
    transition: str | None = Field(default=None, max_length=200)
    notes: str | None = None


class SetlistItemUpdate(BaseModel):
    """Частичное обновление позиции сет-листа."""

    key: str | None = Field(default=None, max_length=10)
    bpm: int | None = Field(default=None, ge=20, le=400)
    leader_membership_id: UUID | None = None
    transition: str | None = Field(default=None, max_length=200)
    notes: str | None = None


class SetlistItemRead(BaseModel):
    """Позиция сет-листа."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    setlist_id: UUID
    song_id: UUID
    position: int
    key: str | None = None
    bpm: int | None = None
    leader_membership_id: UUID | None = None
    transition: str | None = None
    notes: str | None = None


class SetlistUpdate(BaseModel):
    """Обновление метаданных сет-листа."""

    notes: str | None = None
    is_published: bool | None = None


class SetlistRead(BaseModel):
    """Сет-лист события с позициями."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    event_id: UUID
    notes: str | None = None
    is_published: bool
    public_token: str | None = None
    updated_at: datetime
    items: list[SetlistItemRead] = Field(default_factory=list)


class PublicSetlistItemRead(BaseModel):
    """Позиция публичного сет-листа (без внутренних id)."""

    position: int
    song_title: str
    song_artist: str | None = None
    key: str | None = None
    bpm: int | None = None
    transition: str | None = None
    notes: str | None = None


class PublicSetlistRead(BaseModel):
    """Публичный просмотр опубликованного сет-листа (гость, без авторизации)."""

    team_name: str
    event_title: str
    service_datetime: datetime
    location: str | None = None
    setlist_notes: str | None = None
    items: list[PublicSetlistItemRead] = Field(default_factory=list)


class ItemMove(BaseModel):
    """Перемещение позиции в сет-листе вверх/вниз (MVP — без drag&drop)."""

    direction: str = Field(pattern="^(up|down)$")
