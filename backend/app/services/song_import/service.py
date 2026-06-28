"""Сервис импорта песен из URL и текста."""

from __future__ import annotations

import logging
import uuid

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ValidationError
from app.models.song import Song
from app.schemas.song import SongCreate, SongSourceCreate, SongVersionCreate
from app.schemas.song_import import SongImportConfirmRequest, SongImportPreviewRead
from app.services.song_import.providers import paste
from app.services.song_import.registry import find_url_provider
from app.services.song_import.types import ImportPreview
from app.services.song_service import SongService

logger = logging.getLogger(__name__)

_RATE_LIMIT_KEY = "song_import:preview:{team_id}"
_RATE_LIMIT_MAX = 10
_RATE_LIMIT_WINDOW_SECONDS = 60


class SongImportService:
    """Оркестрация импорта: preview и сохранение."""

    def __init__(self, db: AsyncSession, redis: Redis) -> None:
        self._db = db
        self._redis = redis
        self._song_service = SongService(db)

    async def preview_from_url(self, *, team_id: uuid.UUID, url: str) -> SongImportPreviewRead:
        """Загружает и разбирает страницу по URL."""
        await self._check_rate_limit(team_id)
        provider_entry = find_url_provider(url)
        if provider_entry is None:
            msg = "Ссылка не поддерживается. Доступны: holychords.pro, fonki.pro, kg-music.club"
            raise ValidationError(msg)

        _, parse_url = provider_entry
        try:
            result = await parse_url(url)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        logger.info(
            "Импорт: предпросмотр",
            extra={"team_id": str(team_id), "provider": result.provider, "url": url},
        )
        return _to_read(result)

    async def preview_from_text(
        self,
        *,
        team_id: uuid.UUID,
        raw_text: str,
    ) -> SongImportPreviewRead:
        """Разбирает вставленный текст."""
        await self._check_rate_limit(team_id)
        result = paste.parse_text(raw_text)
        logger.info(
            "Импорт: предпросмотр текста",
            extra={"team_id": str(team_id), "provider": result.provider},
        )
        return _to_read(result)

    async def confirm_import(
        self,
        *,
        team_id: uuid.UUID,
        creator_id: uuid.UUID,
        payload: SongImportConfirmRequest,
    ) -> Song:
        """Создаёт песню, primary-версию и источник из подтверждённого превью."""
        song = await self._song_service.create_song(
            team_id=team_id,
            creator_id=creator_id,
            payload=SongCreate(
                title=payload.title,
                artist=payload.artist,
                language=payload.language,
                original_key=payload.original_key,
                default_key=payload.default_key or payload.original_key,
                bpm=payload.bpm,
                meter=payload.meter,
                tags=payload.tags,
            ),
        )

        version_key = payload.default_key or payload.original_key
        await self._song_service.add_version(
            team_id=team_id,
            song_id=song.id,
            payload=SongVersionCreate(
                content=payload.chordpro_content,
                key=version_key,
                is_primary=True,
            ),
        )

        if payload.source_url:
            await self._song_service.add_source(
                team_id=team_id,
                song_id=song.id,
                payload=SongSourceCreate(
                    type="other",
                    url=payload.source_url,
                    title=payload.title,
                    artist=payload.artist,
                    original_key=payload.original_key,
                    team_key=payload.default_key,
                    notes=f"Импорт ({payload.provider or 'unknown'})",
                ),
            )

        logger.info(
            "Импорт: песня создана",
            extra={"team_id": str(team_id), "song_id": str(song.id)},
        )
        return song

    async def _check_rate_limit(self, team_id: uuid.UUID) -> None:
        key = _RATE_LIMIT_KEY.format(team_id=team_id)
        count = await self._redis.incr(key)
        if count == 1:
            await self._redis.expire(key, _RATE_LIMIT_WINDOW_SECONDS)
        if count > _RATE_LIMIT_MAX:
            msg = "Слишком много запросов импорта. Подождите минуту."
            raise ValidationError(msg)


def _to_read(preview: ImportPreview) -> SongImportPreviewRead:
    return SongImportPreviewRead(
        provider=preview.provider,
        title=preview.title,
        artist=preview.artist,
        original_key=preview.original_key,
        default_key=preview.default_key,
        bpm=preview.bpm,
        meter=preview.meter,
        chordpro_content=preview.chordpro_content,
        source_url=preview.source_url,
        warnings=preview.warnings,
        confidence=preview.confidence,
    )
