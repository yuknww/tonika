"""Pydantic-схемы live mode: самодостаточный payload для офлайн-кэша.

Аккорды/транспонирование/Nashville считаются на клиенте (см. docs/architecture/chords.md);
сервер отдаёт только исходный ChordPro, тональности и ролевые подсказки.
Личные пометки к секциям — общая схема `SectionNoteRead` из `schemas.prepare`.
"""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import PrepViewPreset
from app.schemas.prepare import SectionNoteRead


class LiveRoleHint(BaseModel):
    """Подсказка по роли для песни (SongMaterial типа note)."""

    team_role_id: UUID | None = None
    title: str
    note: str | None = None


class LiveSong(BaseModel):
    """Песня в live-сете: ChordPro и метаданные на конкретное служение."""

    setlist_item_id: UUID
    song_id: UUID
    position: int
    title: str
    artist: str | None = None
    key: str | None = None
    bpm: int | None = None
    transition: str | None = None
    item_notes: str | None = None
    content: str | None = None
    hints: list[LiveRoleHint] = Field(default_factory=list)
    prep_view_preset: PrepViewPreset | str = PrepViewPreset.FULL
    section_notes: list[SectionNoteRead] = Field(default_factory=list)


class LiveResponse(BaseModel):
    """Самодостаточный JSON live mode для кэширования service worker'ом."""

    event_id: UUID
    title: str
    service_datetime: datetime
    setlist_notes: str | None = None
    my_role_ids: list[UUID] = Field(default_factory=list)
    songs: list[LiveSong] = Field(default_factory=list)
