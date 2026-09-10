"""Сервис импорта песен из URL, текста и файлов: оркестрация предпросмотра и сохранения.

Наружу отдаёт только Pydantic-схемы (`SongImportPreviewRead`, `SongRead`). Разбор по типам
источников разложен по модулям пакета: `providers` (сайты, вставленный текст),
`file_pipeline` (PDF/DOCX/фото и AI), `rate_limit`, `mappers`. Выбор способа импорта
по `source` — здесь, а не в роутере.
"""

from __future__ import annotations

import logging
import uuid

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ValidationError
from app.core.import_files import detect_file_kind, guess_content_type
from app.core.logging import swallow_side_effect
from app.integrations import s3 as s3_client
from app.schemas.song import SongCreate, SongRead, SongSourceCreate, SongVersionCreate
from app.schemas.song_import import (
    SongImportConfirmRequest,
    SongImportPreviewRead,
    SongImportPreviewRequest,
    SongImportUploadUrlCreate,
    SongImportUploadUrlRead,
)
from app.services.song_import import rate_limit
from app.services.song_import.ai.client import AiImportClient
from app.services.song_import.file_pipeline import FilePreviewPipeline
from app.services.song_import.mappers import preview_to_read
from app.services.song_import.providers import paste
from app.services.song_import.providers.file import title_from_filename
from app.services.song_import.registry import find_url_provider
from app.services.song_import.types import ImportPreview
from app.services.song_service import SongService

logger = logging.getLogger(__name__)


class SongImportService:
    """Оркестрация импорта: preview и сохранение."""

    def __init__(self, db: AsyncSession, redis: Redis) -> None:
        self._db = db
        self._redis = redis
        self._song_service = SongService(db)
        self._files = FilePreviewPipeline(db, redis, AiImportClient())

    async def create_import_upload_url(
        self,
        *,
        team_id: uuid.UUID,
        payload: SongImportUploadUrlCreate,
    ) -> SongImportUploadUrlRead:
        """Presigned URL для временного файла импорта (без учёта storage quota)."""
        detect_file_kind(original_name=payload.original_name, content_type=payload.content_type)
        s3_key = s3_client.build_import_s3_key(team_id=team_id, original_name=payload.original_name)
        put_mime = payload.content_type.split(";")[0].strip()
        if put_mime == "application/octet-stream":
            put_mime = guess_content_type(payload.original_name)
        upload_url = s3_client.generate_presigned_upload_url(s3_key=s3_key, content_type=put_mime)
        return SongImportUploadUrlRead(
            upload_url=upload_url,
            s3_key=s3_key,
            content_type=put_mime,
            expires_in=s3_client.PRESIGNED_UPLOAD_TTL_SECONDS,
        )

    async def preview(
        self,
        *,
        team_id: uuid.UUID,
        payload: SongImportPreviewRequest,
    ) -> SongImportPreviewRead:
        """Предпросмотр по ссылке, тексту или файлу — в зависимости от `payload.source`.

        Согласованность `source` и полей уже проверена валидатором схемы.
        """
        if payload.source == "url":
            return await self.preview_from_url(team_id=team_id, url=str(payload.url))
        if payload.source == "text":
            return await self.preview_from_text(team_id=team_id, raw_text=payload.raw_text or "")
        return await self.preview_from_file(team_id=team_id, s3_key=payload.s3_key or "")

    async def preview_from_url(self, *, team_id: uuid.UUID, url: str) -> SongImportPreviewRead:
        """Загружает и разбирает страницу по URL.

        Raises:
            ValidationError: сайт не поддерживается или страница не разобралась.
        """
        await rate_limit.check_preview_rate_limit(self._redis, team_id=team_id)
        provider_entry = find_url_provider(url)
        if provider_entry is None:
            raise ValidationError(
                "Ссылка не поддерживается. Доступны: holychords.pro, fonki.pro, kg-music.club"
            )

        _, parse_url = provider_entry
        try:
            result = await parse_url(url)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        logger.info(
            "Импорт: предпросмотр",
            extra={"team_id": str(team_id), "provider": result.provider, "url": url},
        )
        return preview_to_read(result)

    async def preview_from_text(
        self,
        *,
        team_id: uuid.UUID,
        raw_text: str,
    ) -> SongImportPreviewRead:
        """Разбирает вставленный текст."""
        await rate_limit.check_preview_rate_limit(self._redis, team_id=team_id)
        result = paste.parse_text(raw_text)
        logger.info(
            "Импорт: предпросмотр текста",
            extra={"team_id": str(team_id), "provider": result.provider},
        )
        return preview_to_read(result)

    async def preview_from_file(
        self,
        *,
        team_id: uuid.UUID,
        s3_key: str,
    ) -> SongImportPreviewRead:
        """Разбирает загруженный PDF, DOCX или фото; временный файл удаляется в любом случае.

        Raises:
            ValidationError: чужой ключ, файл не найден, слишком большой или не разобрался.
        """
        await rate_limit.check_preview_rate_limit(self._redis, team_id=team_id)
        try:
            s3_client.validate_import_s3_key(team_id=team_id, s3_key=s3_key)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        original_name = s3_key.rsplit("/", 1)[-1]
        try:
            result = await self._preview_uploaded(
                team_id=team_id, s3_key=s3_key, original_name=original_name
            )
        finally:
            try:
                s3_client.delete_object(s3_key=s3_key)
            except Exception:
                logger.warning("Импорт: не удалось удалить temp-файл", extra={"s3_key": s3_key})

        logger.info(
            "Импорт: предпросмотр файла",
            extra={"team_id": str(team_id), "provider": result.provider},
        )
        return preview_to_read(result)

    async def _preview_uploaded(
        self, *, team_id: uuid.UUID, s3_key: str, original_name: str
    ) -> ImportPreview:
        """Скачивает временный файл, определяет тип и передаёт в файловый конвейер."""
        try:
            data = s3_client.get_object_bytes(s3_key=s3_key)
        except Exception as exc:
            logger.warning("Импорт: не удалось скачать файл", exc_info=exc)
            raise ValidationError("Файл не найден или уже обработан. Загрузите снова.") from exc

        if len(data) > s3_client.MAX_IMPORT_BYTES:
            raise ValidationError("Файл слишком большой (максимум 15 МБ)")

        content_type = guess_content_type(original_name)
        try:
            kind = detect_file_kind(original_name=original_name, content_type=content_type)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        title_hint = title_from_filename(original_name)
        if kind == "photo":
            return await self._files.preview_photo(
                team_id=team_id, data=data, content_type=content_type, title_hint=title_hint
            )
        return await self._files.preview_document(
            team_id=team_id, kind=kind, data=data, title_hint=title_hint
        )

    async def confirm_import(
        self,
        *,
        team_id: uuid.UUID,
        creator_id: uuid.UUID,
        payload: SongImportConfirmRequest,
    ) -> SongRead:
        """Создаёт песню, primary-версию и источник из подтверждённого превью.

        Каждый вызов `SongService` коммитит свою транзакцию, поэтому сбой на версии или
        источнике оставил бы песню без текста, занимающую слот лимита `max_songs`.
        Общей транзакции у агрегата нет — вместо неё компенсируем: удаляем песню
        (`delete_song` вернёт и счётчик команды) и пробрасываем исходную ошибку.
        """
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

        try:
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
        except Exception:
            await self._db.rollback()
            with swallow_side_effect(
                logger,
                "Не удалось удалить песню после неудачного импорта",
                team_id=str(team_id),
                song_id=str(song.id),
            ):
                await self._song_service.delete_song(team_id=team_id, song_id=song.id)
            raise

        logger.info(
            "Импорт: песня создана",
            extra={"team_id": str(team_id), "song_id": str(song.id)},
        )
        return song
