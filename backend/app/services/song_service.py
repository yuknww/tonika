"""Сервис песен: CRUD, версии (ChordPro), источники и копирование между командами.

Наружу отдаёт только Pydantic-схемы `app.schemas.song`; вычисляемые поля `SongRead`
(`locked`, `last_sung_at`) заполняются здесь, а не в роутере.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import has_permission
from app.models.enums import AccessLevel
from app.models.song import Song, SongSource, SongVersion
from app.repositories import membership_repo, song_repo, team_repo
from app.schemas.song import (
    SongCreate,
    SongDetailRead,
    SongRead,
    SongSourceCreate,
    SongSourceRead,
    SongSourceUpdate,
    SongUpdate,
    SongVersionCreate,
    SongVersionRead,
)
from app.services import billing_service

logger = logging.getLogger(__name__)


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
    ) -> SongRead:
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
        return SongRead.model_validate(song)

    async def list_songs(
        self,
        *,
        team_id: uuid.UUID,
        query: str | None,
    ) -> list[SongRead]:
        """Возвращает песни команды (с опциональным поиском).

        Заполняет `locked` (лимит тарифа) и `last_sung_at` (последнее прошедшее служение).
        """
        songs = await song_repo.list_for_team(self._db, team_id=team_id, query=query)
        locked_ids = await billing_service.locked_song_ids(self._db, team_id=team_id)
        last_sung = await self._last_sung_at_map(
            team_id=team_id, song_ids=[song.id for song in songs]
        )
        items: list[SongRead] = []
        for song in songs:
            read = SongRead.model_validate(song)
            read.locked = song.id in locked_ids
            read.last_sung_at = last_sung.get(song.id)
            items.append(read)
        return items

    async def get_detail(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> SongDetailRead:
        """Возвращает песню с версиями, источниками и датой последнего исполнения.

        Raises:
            NotFoundError: песня не найдена.
            PermissionDeniedError: песня заблокирована лимитом тарифа.
        """
        song, versions, sources = await self._detail_parts(team_id=team_id, song_id=song_id)
        last_sung = await self._last_sung_at_map(team_id=team_id, song_ids=[song_id])
        base = SongRead.model_validate(song)
        base.last_sung_at = last_sung.get(song_id)
        return SongDetailRead(
            **base.model_dump(),
            versions=[SongVersionRead.model_validate(v) for v in versions],
            sources=[SongSourceRead.model_validate(s) for s in sources],
        )

    async def update_song(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        payload: SongUpdate,
    ) -> SongRead:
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
        return SongRead.model_validate(song)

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
    ) -> SongVersionRead:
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
        return SongVersionRead.model_validate(version)

    async def add_source(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        payload: SongSourceCreate,
    ) -> SongSourceRead:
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
        return SongSourceRead.model_validate(source)

    async def update_source(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        source_id: uuid.UUID,
        payload: SongSourceUpdate,
    ) -> SongSourceRead:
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
        return SongSourceRead.model_validate(source)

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
    ) -> SongRead:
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

        source, versions, sources = await self._detail_parts(
            team_id=source_team_id, song_id=song_id
        )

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

        for version in versions:
            await song_repo.create_version(
                self._db,
                song_id=new_song.id,
                content=version.content,
                key=version.key,
                notes=version.notes,
                is_primary=version.is_primary,
            )

        for src in sources:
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
        return SongRead.model_validate(new_song)

    async def _detail_parts(
        self, *, team_id: uuid.UUID, song_id: uuid.UUID
    ) -> tuple[Song, list[SongVersion], list[SongSource]]:
        """Песня с версиями и источниками; проверяет, что она не заблокирована тарифом."""
        song = await self._require_song(team_id=team_id, song_id=song_id)
        await billing_service.require_song_unlocked(self._db, team_id=team_id, song_id=song_id)
        versions = await song_repo.list_versions(self._db, song_id=song_id)
        sources = await song_repo.list_sources(self._db, song_id=song_id)
        return song, versions, sources

    async def _last_sung_at_map(
        self, *, team_id: uuid.UUID, song_ids: list[uuid.UUID]
    ) -> dict[uuid.UUID, datetime]:
        """Дата последнего прошедшего служения по каждой песне."""
        return await song_repo.last_sung_at_by_song_ids(
            self._db,
            team_id=team_id,
            song_ids=song_ids,
            now=datetime.now(UTC),
        )

    async def _require_song(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> Song:
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")
        return song
