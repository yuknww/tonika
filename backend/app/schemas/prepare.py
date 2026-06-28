"""Pydantic-схемы подготовки к служению и личных prefs."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import PrepViewPreset, SongPrepStatus


class PrepareEventRead(BaseModel):
    """Контекст служения для экрана подготовки."""

    event_id: UUID
    title: str
    service_datetime: datetime
    soundcheck_datetime: datetime | None
    rehearsal_datetime: datetime | None
    my_role_ids: list[UUID]
    my_role_names: list[str]


class PrepareSummaryRead(BaseModel):
    """Сводка прогресса по песням сет-листа."""

    songs_total: int
    songs_ready: int


class PrepareMaterialRead(BaseModel):
    """Материал с прогрессом (для экрана песни)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    kind: str
    title: str
    url: str | None
    file_id: UUID | None
    note: str | None
    team_role_id: UUID | None
    progress: str


class PrepareSongRead(BaseModel):
    """Песня в списке подготовки."""

    song_id: UUID
    title: str
    key: str | None
    position: int
    prep_status: SongPrepStatus | str


class PrepareRead(BaseModel):
    """Агрегат подготовки к служению."""

    event: PrepareEventRead
    summary: PrepareSummaryRead
    songs: list[PrepareSongRead]


class PrepareSongDetailRead(BaseModel):
    """Детали подготовки одной песни к служению."""

    song_id: UUID
    title: str
    key: str | None
    position: int
    prep_status: SongPrepStatus | str
    prep_view_preset: PrepViewPreset | str
    materials: list[PrepareMaterialRead]
    section_notes: list[SectionNoteRead]


class SectionNoteRead(BaseModel):
    """Личная пометка к секции ChordPro."""

    model_config = ConfigDict(from_attributes=True)

    section_index: int
    section_title: str
    note: str
    updated_at: datetime


class SectionNoteUpsert(BaseModel):
    """Тело сохранения пометки к секции."""

    section_title: str = Field(max_length=200)
    note: str = Field(max_length=4000)


class SongPrefsUpdate(BaseModel):
    """Обновление пресета вида."""

    prep_view_preset: PrepViewPreset


class SongPrefsRead(BaseModel):
    """Персональный пресет вида."""

    prep_view_preset: PrepViewPreset | str


class PrepStatusUpdate(BaseModel):
    """Явная смена статуса подготовки песни к служению."""

    status: SongPrepStatus


class SongPrepContextActiveEventRead(BaseModel):
    """Активное служение для подготовки песни (ближайшее с назначением и песней в сете)."""

    event_id: UUID
    title: str
    service_datetime: datetime
    key: str | None
    prep_status: SongPrepStatus | str
    materials: list[PrepareMaterialRead]


class SongPrepContextRead(BaseModel):
    """Агрегат подготовки на экране песни: prefs, заметки, опционально активное служение."""

    prep_view_preset: PrepViewPreset | str
    section_notes: list[SectionNoteRead]
    active_event: SongPrepContextActiveEventRead | None = None
