"""Сервис песен: CRUD, версии (ChordPro) и источники."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass, field

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.models.song import Song, SongSource, SongVersion
from app.repositories import song_repo, team_repo
from app.schemas.song import (
    SongCreate,
    SongSourceCreate,
    SongUpdate,
    SongVersionCreate,
)

logger = logging.getLogger(__name__)


@dataclass
class SongDetail:
    """Песня с версиями и источниками."""

    song: Song
    versions: list[SongVersion] = field(default_factory=list)
    sources: list[SongSource] = field(default_factory=list)


class SongService:
    """Бизнес-логика песен."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def create_song(
        self,
        *,
        team_id: uuid.UUID,
        creator_id: uuid.UUID,
        payload: SongCreate,
    ) -> Song:
        """Создаёт песню и инкрементит счётчик использования."""
        song = await song_repo.create_song(
            self._db,
            team_id=team_id,
            title=payload.title,
            artist=payload.artist,
            language=payload.language,
            original_key=payload.original_key,
            default_key=payload.default_key,
            bpm=payload.bpm,
            meter=payload.meter,
            tags=payload.tags,
            created_by=creator_id,
        )
        usage = await team_repo.get_usage(self._db, team_id=team_id)
        if usage is not None:
            usage.song_count += 1

        await self._db.commit()
        await self._db.refresh(song)
        logger.info("Песня создана", extra={"team_id": str(team_id), "song_id": str(song.id)})
        return song

    async def list_songs(
        self,
        *,
        team_id: uuid.UUID,
        query: str | None,
    ) -> list[Song]:
        """Возвращает песни команды (с опциональным поиском)."""
        return await song_repo.list_for_team(self._db, team_id=team_id, query=query)

    async def get_detail(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> SongDetail:
        """Возвращает песню с версиями и источниками.

        Raises:
            NotFoundError: песня не найдена.
        """
        song = await self._require_song(team_id=team_id, song_id=song_id)
        versions = await song_repo.list_versions(self._db, song_id=song_id)
        sources = await song_repo.list_sources(self._db, song_id=song_id)
        return SongDetail(song=song, versions=versions, sources=sources)

    async def update_song(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        payload: SongUpdate,
    ) -> Song:
        """Частично обновляет песню.

        Raises:
            NotFoundError: песня не найдена.
        """
        song = await self._require_song(team_id=team_id, song_id=song_id)
        data = payload.model_dump(exclude_unset=True)
        for key, value in data.items():
            setattr(song, key, value)
        await self._db.commit()
        await self._db.refresh(song)
        return song

    async def delete_song(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> None:
        """Удаляет песню и декрементит счётчик использования.

        Raises:
            NotFoundError: песня не найдена.
        """
        song = await self._require_song(team_id=team_id, song_id=song_id)
        await song_repo.delete_song(self._db, song=song)
        usage = await team_repo.get_usage(self._db, team_id=team_id)
        if usage is not None and usage.song_count > 0:
            usage.song_count -= 1
        await self._db.commit()

    async def add_version(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        payload: SongVersionCreate,
    ) -> SongVersion:
        """Добавляет версию текста. Если is_primary — снимает флаг с прежней основной.

        Raises:
            NotFoundError: песня не найдена.
        """
        await self._require_song(team_id=team_id, song_id=song_id)

        if payload.is_primary:
            current = await song_repo.get_primary_version(self._db, song_id=song_id)
            if current is not None:
                current.is_primary = False
                await self._db.flush()

        version = await song_repo.create_version(
            self._db,
            song_id=song_id,
            content=payload.content,
            key=payload.key,
            notes=payload.notes,
            is_primary=payload.is_primary,
        )
        await self._db.commit()
        await self._db.refresh(version)
        return version

    async def add_source(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        payload: SongSourceCreate,
    ) -> SongSource:
        """Добавляет источник/оригинал песни.

        Raises:
            NotFoundError: песня не найдена.
        """
        await self._require_song(team_id=team_id, song_id=song_id)
        source = await song_repo.create_source(
            self._db,
            song_id=song_id,
            type_=payload.type,
            url=payload.url,
            title=payload.title,
            artist=payload.artist,
            original_key=payload.original_key,
            team_key=payload.team_key,
            notes=payload.notes,
        )
        await self._db.commit()
        await self._db.refresh(source)
        return source

    async def _require_song(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> Song:
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")
        return song
