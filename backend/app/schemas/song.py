"""Pydantic-схемы песен, версий (ChordPro) и источников."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class SongCopyCreate(BaseModel):
    """Копирование песни в другую команду пользователя."""

    target_team_id: UUID


class SongCreate(BaseModel):
    """Создание песни."""

    title: str = Field(min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    language: str | None = Field(default=None, max_length=20)
    original_key: str | None = Field(default=None, max_length=10)
    default_key: str | None = Field(default=None, max_length=10)
    bpm: int | None = Field(default=None, ge=20, le=400)
    meter: str | None = Field(default=None, max_length=10)
    tags: list[str] = Field(default_factory=list)


class SongUpdate(BaseModel):
    """Частичное обновление песни."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    language: str | None = Field(default=None, max_length=20)
    original_key: str | None = Field(default=None, max_length=10)
    default_key: str | None = Field(default=None, max_length=10)
    bpm: int | None = Field(default=None, ge=20, le=400)
    meter: str | None = Field(default=None, max_length=10)
    tags: list[str] | None = None


class SongRead(BaseModel):
    """Краткое представление песни."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    team_id: UUID
    title: str
    artist: str | None = None
    language: str | None = None
    original_key: str | None = None
    default_key: str | None = None
    bpm: int | None = None
    meter: str | None = None
    tags: list[str] = Field(default_factory=list)
    created_at: datetime
    # Песня заблокирована лимитом тарифа (доступны только N самых ранних). См. monetization.md.
    locked: bool = False
    # Дата последнего прошедшего служения, где песня была в сет-листе (не колонка БД).
    last_sung_at: datetime | None = None


class SongVersionCreate(BaseModel):
    """Создание версии текста с аккордами (ChordPro)."""

    content: str = Field(min_length=1)
    key: str | None = Field(default=None, max_length=10)
    notes: str | None = None
    is_primary: bool = False


class SongVersionRead(BaseModel):
    """Версия текста с аккордами."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    song_id: UUID
    key: str | None = None
    content: str
    notes: str | None = None
    is_primary: bool
    created_at: datetime


class SongSourceCreate(BaseModel):
    """Создание источника/оригинала песни."""

    type: str = "other"
    url: str | None = Field(default=None, max_length=1000)
    title: str | None = Field(default=None, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    original_key: str | None = Field(default=None, max_length=10)
    team_key: str | None = Field(default=None, max_length=10)
    notes: str | None = None


class SongSourceUpdate(BaseModel):
    """Частичное обновление источника песни."""

    type: str | None = Field(default=None, max_length=20)
    url: str | None = Field(default=None, max_length=1000)
    title: str | None = Field(default=None, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    original_key: str | None = Field(default=None, max_length=10)
    team_key: str | None = Field(default=None, max_length=10)
    notes: str | None = None


class SongSourceRead(BaseModel):
    """Источник/оригинал песни."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    song_id: UUID
    type: str
    url: str | None = None
    title: str | None = None
    artist: str | None = None
    original_key: str | None = None
    team_key: str | None = None
    notes: str | None = None


class SongDetailRead(SongRead):
    """Детальное представление песни с версиями и источниками."""

    versions: list[SongVersionRead] = Field(default_factory=list)
    sources: list[SongSourceRead] = Field(default_factory=list)
