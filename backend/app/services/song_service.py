"""Сервис песен: CRUD, версии (ChordPro) и источники."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import has_permission
from app.models.enums import AccessLevel
from app.models.song import Song, SongSource, SongVersion
from app.repositories import membership_repo, song_repo, team_repo
from app.schemas.song import (
    SongCreate,
    SongSourceCreate,
    SongSourceUpdate,
    SongUpdate,
    SongVersionCreate,
)
from app.services import billing_service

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
        await billing_service.check_limit(
            self._db,
            team_id=team_id,
            resource="max_songs",
            increment=1,
        )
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

    async def last_sung_at_map(
        self,
        *,
        team_id: uuid.UUID,
        song_ids: list[uuid.UUID],
        now: datetime | None = None,
    ) -> dict[uuid.UUID, datetime]:
        """Дата последнего прошедшего служения по каждой песне."""
        return await song_repo.last_sung_at_by_song_ids(
            self._db,
            team_id=team_id,
            song_ids=song_ids,
            now=now or datetime.now(UTC),
        )

    async def locked_song_ids(self, *, team_id: uuid.UUID) -> set[uuid.UUID]:
        """Возвращает id песен, заблокированных лимитом тарифа (для пометки в списке)."""
        return await billing_service.locked_song_ids(self._db, team_id=team_id)

    async def get_detail(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> SongDetail:
        """Возвращает песню с версиями и источниками.

        Raises:
            NotFoundError: песня не найдена.
            PermissionDeniedError: песня заблокирована лимитом тарифа.
        """
        song = await self._require_song(team_id=team_id, song_id=song_id)
        await billing_service.require_song_unlocked(self._db, team_id=team_id, song_id=song_id)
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

    async def update_source(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        source_id: uuid.UUID,
        payload: SongSourceUpdate,
    ) -> SongSource:
        """Частично обновляет источник песни."""
        await self._require_song(team_id=team_id, song_id=song_id)
        source = await song_repo.get_source(self._db, song_id=song_id, source_id=source_id)
        if source is None:
            raise NotFoundError("Источник не найден")

        data = payload.model_dump(exclude_unset=True)
        for key, value in data.items():
            setattr(source, key, value)
        await self._db.commit()
        await self._db.refresh(source)
        return source

    async def delete_source(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        source_id: uuid.UUID,
    ) -> None:
        """Удаляет источник песни."""
        await self._require_song(team_id=team_id, song_id=song_id)
        source = await song_repo.get_source(self._db, song_id=song_id, source_id=source_id)
        if source is None:
            raise NotFoundError("Источник не найден")
        await song_repo.delete_source(self._db, source=source)
        await self._db.commit()

    async def copy_song(
        self,
        *,
        source_team_id: uuid.UUID,
        song_id: uuid.UUID,
        target_team_id: uuid.UUID,
        user_id: uuid.UUID,
        creator_id: uuid.UUID,
    ) -> Song:
        """Копирует песню (метаданные, версии, источники) в другую команду пользователя."""
        if source_team_id == target_team_id:
            raise ValidationError("Целевая команда должна отличаться от исходной")

        target_team = await team_repo.get_by_id(self._db, team_id=target_team_id)
        if target_team is None:
            raise NotFoundError("Целевая команда не найдена")

        target_membership = await membership_repo.get_by_user_team(
            self._db,
            user_id=user_id,
            team_id=target_team_id,
        )
        if target_membership is None or not has_permission(
            AccessLevel(target_membership.access_level),
            "song.edit",
        ):
            raise PermissionDeniedError("Нет прав редактировать песни в целевой команде")

        await billing_service.require_feature(
            self._db,
            team_id=source_team_id,
            feature="song_transfer",
        )
        await billing_service.check_limit(
            self._db,
            team_id=target_team_id,
            resource="max_songs",
            increment=1,
        )

        detail = await self.get_detail(team_id=source_team_id, song_id=song_id)
        source = detail.song

        new_song = await song_repo.create_song(
            self._db,
            team_id=target_team_id,
            title=source.title,
            artist=source.artist,
            language=source.language,
            original_key=source.original_key,
            default_key=source.default_key,
            bpm=source.bpm,
            meter=source.meter,
            tags=list(source.tags or []),
            created_by=creator_id,
        )

        for version in detail.versions:
            await song_repo.create_version(
                self._db,
                song_id=new_song.id,
                content=version.content,
                key=version.key,
                notes=version.notes,
                is_primary=version.is_primary,
            )

        for src in detail.sources:
            await song_repo.create_source(
                self._db,
                song_id=new_song.id,
                type_=src.type,
                url=src.url,
                title=src.title,
                artist=src.artist,
                original_key=src.original_key,
                team_key=src.team_key,
                notes=src.notes,
            )

        usage = await team_repo.get_usage(self._db, team_id=target_team_id)
        if usage is not None:
            usage.song_count += 1

        await self._db.commit()
        await self._db.refresh(new_song)
        logger.info(
            "Песня скопирована в другую команду",
            extra={
                "source_team_id": str(source_team_id),
                "target_team_id": str(target_team_id),
                "song_id": str(song_id),
                "new_song_id": str(new_song.id),
            },
        )
        return new_song

    async def _require_song(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> Song:
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")
        return song
