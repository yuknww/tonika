"""Сервис live mode: сборка самодостаточного payload для офлайн-кэша.

Сервер не пересчитывает аккорды (см. docs/architecture/chords.md) — отдаёт исходный
ChordPro, тональности на служение и ролевые подсказки. Транспонирование/Nashville — клиент.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.models.enums import PrepViewPreset, SongMaterialKind
from app.models.event import Event
from app.models.material import SongMaterial
from app.models.prepare import MembershipSongSectionNote
from app.models.setlist import SetlistItem
from app.models.song import Song
from app.repositories import (
    event_repo,
    material_repo,
    membership_repo,
    prepare_repo,
    setlist_repo,
    song_repo,
)
from app.services import billing_service


@dataclass
class LiveSongData:
    """Данные одной песни в live-сете."""

    item: SetlistItem
    song: Song
    content: str | None
    hints: list[SongMaterial] = field(default_factory=list)
    prep_view_preset: str = PrepViewPreset.FULL
    section_notes: list[MembershipSongSectionNote] = field(default_factory=list)


@dataclass
class LiveData:
    """Полный набор данных live mode для события."""

    event: Event
    setlist_notes: str | None
    my_role_ids: list[uuid.UUID]
    songs: list[LiveSongData] = field(default_factory=list)


class LiveService:
    """Сборка live-данных события."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def get_live(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> LiveData:
        """Возвращает самодостаточные данные live mode.

        Raises:
            NotFoundError: событие или сет-лист не найдены.
        """
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        setlist = await setlist_repo.get_by_event(self._db, event_id=event_id)
        if setlist is None:
            raise NotFoundError("Сет-лист не найден")

        items = await setlist_repo.list_items(self._db, setlist_id=setlist.id)
        song_ids = [item.song_id for item in items]

        # Подсказки по ролям: материалы-заметки для песен сета.
        materials = await material_repo.list_for_songs(self._db, song_ids=song_ids)
        hints_by_song: dict[uuid.UUID, list[SongMaterial]] = {}
        for material in materials:
            if material.kind == SongMaterialKind.NOTE:
                hints_by_song.setdefault(material.song_id, []).append(material)

        # Анти-абуз: песни сверх лимита тарифа скрываем и в live (контент не отдаём).
        locked_ids = await billing_service.locked_song_ids(self._db, team_id=team_id)

        songs: list[LiveSongData] = []
        for item in items:
            song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=item.song_id)
            if song is None:
                continue
            locked = item.song_id in locked_ids
            content = None if locked else await self._primary_content(song_id=item.song_id)
            songs.append(
                LiveSongData(
                    item=item,
                    song=song,
                    content=content,
                    hints=[] if locked else hints_by_song.get(item.song_id, []),
                )
            )

        my_role_ids = await self._my_role_ids(team_id=team_id, event_id=event_id, user_id=user_id)
        membership = await membership_repo.get_by_user_team(
            self._db, user_id=user_id, team_id=team_id
        )

        if membership is not None:
            for live_song in songs:
                prefs = await prepare_repo.get_prefs(
                    self._db, membership_id=membership.id, song_id=live_song.song.id
                )
                if prefs is not None:
                    live_song.prep_view_preset = prefs.prep_view_preset
                live_song.section_notes = await prepare_repo.list_section_notes(
                    self._db, membership_id=membership.id, song_id=live_song.song.id
                )

        return LiveData(
            event=event,
            setlist_notes=setlist.notes,
            my_role_ids=my_role_ids,
            songs=songs,
        )

    async def _primary_content(self, *, song_id: uuid.UUID) -> str | None:
        primary = await song_repo.get_primary_version(self._db, song_id=song_id)
        if primary is not None:
            return primary.content
        versions = await song_repo.list_versions(self._db, song_id=song_id)
        return versions[0].content if versions else None

    async def _my_role_ids(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> list[uuid.UUID]:
        membership = await membership_repo.get_by_user_team(
            self._db, user_id=user_id, team_id=team_id
        )
        if membership is None:
            return []
        assignment = await event_repo.get_assignment(
            self._db, event_id=event_id, membership_id=membership.id
        )
        if assignment is None:
            return []
        roles = await event_repo.list_assignment_roles(self._db, assignment_ids=[assignment.id])
        return [r.team_role_id for r in roles]
