"""Сервис импорта песен из URL, текста и файлов.

Наружу отдаёт только Pydantic-схемы (`SongImportPreviewRead`, `SongRead`); выбор способа
импорта по `source` — здесь, а не в роутере.
"""

from __future__ import annotations

import logging
import uuid

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import PermissionDeniedError, ValidationError
from app.integrations import s3 as s3_client
from app.schemas.song import SongCreate, SongRead, SongSourceCreate, SongVersionCreate
from app.schemas.song_import import (
    SongImportConfirmRequest,
    SongImportPreviewRead,
    SongImportPreviewRequest,
    SongImportUploadUrlCreate,
    SongImportUploadUrlRead,
)
from app.services import billing_service
from app.services.song_import.ai.client import AiImportClient, AiImportPayload
from app.services.song_import.converters.chordpro_fix import fix_chordpro_content
from app.services.song_import.extractors.detect import detect_file_kind
from app.services.song_import.extractors.docx import extract_docx_text
from app.services.song_import.extractors.pdf import extract_pdf_text
from app.services.song_import.providers import paste
from app.services.song_import.providers.file import (
    AI_CHECK_WARNING,
    AI_MANUAL_WARNING,
    needs_ai_fallback,
    parse_extracted_text,
    title_from_filename,
)
from app.services.song_import.registry import find_url_provider
from app.services.song_import.types import ImportPreview
from app.services.song_service import SongService

logger = logging.getLogger(__name__)

_RATE_LIMIT_KEY = "song_import:preview:{team_id}"
_AI_RATE_LIMIT_KEY = "song_import:ai:{team_id}"
_RATE_LIMIT_MAX = 10
_AI_RATE_LIMIT_MAX = 3
_RATE_LIMIT_WINDOW_SECONDS = 60


class SongImportService:
    """Оркестрация импорта: preview и сохранение."""

    def __init__(self, db: AsyncSession, redis: Redis) -> None:
        self._db = db
        self._redis = redis
        self._song_service = SongService(db)
        self._ai = AiImportClient()

    async def create_import_upload_url(
        self,
        *,
        team_id: uuid.UUID,
        payload: SongImportUploadUrlCreate,
    ) -> SongImportUploadUrlRead:
        """Presigned URL для временного файла импорта (без учёта storage quota)."""
        detect_file_kind(
            original_name=payload.original_name,
            content_type=payload.content_type,
        )
        s3_key = s3_client.build_import_s3_key(
            team_id=team_id,
            original_name=payload.original_name,
        )
        raw_mime = payload.content_type.split(";")[0].strip()
        put_mime = raw_mime
        if raw_mime == "application/octet-stream":
            put_mime = _guess_content_type(payload.original_name)
        upload_url = s3_client.generate_presigned_upload_url(
            s3_key=s3_key,
            content_type=put_mime,
        )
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

    async def preview_from_file(
        self,
        *,
        team_id: uuid.UUID,
        s3_key: str,
    ) -> SongImportPreviewRead:
        """Разбирает загруженный PDF, DOCX или фото."""
        await self._check_rate_limit(team_id)
        try:
            s3_client.validate_import_s3_key(team_id=team_id, s3_key=s3_key)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        original_name = s3_key.rsplit("/", 1)[-1]
        title_hint = title_from_filename(original_name)

        try:
            try:
                data = s3_client.get_object_bytes(s3_key=s3_key)
            except Exception as exc:
                logger.warning("Импорт: не удалось скачать файл", exc_info=exc)
                msg = "Файл не найден или уже обработан. Загрузите снова."
                raise ValidationError(msg) from exc

            if len(data) > s3_client.MAX_IMPORT_BYTES:
                msg = "Файл слишком большой (максимум 15 МБ)"
                raise ValidationError(msg)

            content_type = _guess_content_type(original_name)
            try:
                kind = detect_file_kind(original_name=original_name, content_type=content_type)
            except ValueError as exc:
                raise ValidationError(str(exc)) from exc

            if kind == "photo":
                result = await self._preview_photo(
                    team_id=team_id,
                    data=data,
                    content_type=content_type,
                    title_hint=title_hint,
                )
            else:
                result = await self._preview_document(
                    team_id=team_id,
                    kind=kind,
                    data=data,
                    title_hint=title_hint,
                )
        finally:
            try:
                s3_client.delete_object(s3_key=s3_key)
            except Exception:
                logger.warning("Импорт: не удалось удалить temp-файл", extra={"s3_key": s3_key})

        logger.info(
            "Импорт: предпросмотр файла",
            extra={"team_id": str(team_id), "provider": result.provider, "kind": kind},
        )
        return _to_read(result)

    async def confirm_import(
        self,
        *,
        team_id: uuid.UUID,
        creator_id: uuid.UUID,
        payload: SongImportConfirmRequest,
    ) -> SongRead:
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

    async def _preview_document(
        self,
        *,
        team_id: uuid.UUID,
        kind: str,
        data: bytes,
        title_hint: str,
    ) -> ImportPreview:
        provider = kind
        if kind == "pdf":
            raw_text = extract_pdf_text(data)
        else:
            raw_text = extract_docx_text(data)

        if not raw_text.strip():
            msg = "Не удалось извлечь текст из файла"
            raise ValidationError(msg)

        preview = parse_extracted_text(raw_text, provider=provider, title_hint=title_hint)

        if not needs_ai_fallback(preview):
            return preview

        ai_allowed = await billing_service.feature_enabled(
            self._db,
            team_id=team_id,
            feature="ai_song_import",
        )
        if not ai_allowed or not get_settings().ai_import_enabled:
            warnings = list(preview.warnings)
            if AI_MANUAL_WARNING not in warnings:
                warnings.append(AI_MANUAL_WARNING)
            return ImportPreview(
                provider=preview.provider,
                title=preview.title,
                artist=preview.artist,
                original_key=preview.original_key,
                default_key=preview.default_key,
                bpm=preview.bpm,
                meter=preview.meter,
                chordpro_content=preview.chordpro_content,
                source_url=preview.source_url,
                warnings=warnings,
                confidence=preview.confidence,
            )

        return await self._run_ai_text(
            team_id=team_id,
            raw_text=raw_text,
            title_hint=title_hint,
            provider="ai",
            base_warnings=preview.warnings,
        )

    async def _preview_photo(
        self,
        *,
        team_id: uuid.UUID,
        data: bytes,
        content_type: str,
        title_hint: str,
    ) -> ImportPreview:
        ai_allowed = await billing_service.feature_enabled(
            self._db,
            team_id=team_id,
            feature="ai_song_import",
        )
        if not ai_allowed:
            raise PermissionDeniedError("Импорт фото — на тарифе Team")

        if not get_settings().ai_import_enabled:
            msg = "AI-импорт отключён на сервере"
            raise ValidationError(msg)

        await self._check_ai_rate_limit(team_id)
        try:
            payload = await self._ai.parse_image(
                image_bytes=data,
                content_type=content_type,
                title_hint=title_hint,
            )
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        return _from_ai_payload(payload, provider="photo")

    async def _run_ai_text(
        self,
        *,
        team_id: uuid.UUID,
        raw_text: str,
        title_hint: str,
        provider: str,
        base_warnings: list[str],
    ) -> ImportPreview:
        await self._check_ai_rate_limit(team_id)
        try:
            payload = await self._ai.parse_text(
                raw_text=raw_text,
                title_hint=title_hint,
            )
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        warnings = list(base_warnings)
        warnings.extend(payload.warnings)
        if AI_CHECK_WARNING not in warnings:
            warnings.append(AI_CHECK_WARNING)
        return _from_ai_payload(payload, provider=provider, warnings=warnings)

    async def _check_rate_limit(self, team_id: uuid.UUID) -> None:
        key = _RATE_LIMIT_KEY.format(team_id=team_id)
        count = await self._redis.incr(key)
        if count == 1:
            await self._redis.expire(key, _RATE_LIMIT_WINDOW_SECONDS)
        if count > _RATE_LIMIT_MAX:
            msg = "Слишком много запросов импорта. Подождите минуту."
            raise ValidationError(msg)

    async def _check_ai_rate_limit(self, team_id: uuid.UUID) -> None:
        key = _AI_RATE_LIMIT_KEY.format(team_id=team_id)
        count = await self._redis.incr(key)
        if count == 1:
            await self._redis.expire(key, _RATE_LIMIT_WINDOW_SECONDS)
        if count > _AI_RATE_LIMIT_MAX:
            msg = "Слишком много AI-запросов. Подождите минуту."
            raise ValidationError(msg)


def _guess_content_type(original_name: str) -> str:
    lower = original_name.lower()
    if lower.endswith(".pdf"):
        return "application/pdf"
    if lower.endswith(".docx"):
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    if lower.endswith(".png"):
        return "image/png"
    if lower.endswith(".webp"):
        return "image/webp"
    if lower.endswith((".jpg", ".jpeg")):
        return "image/jpeg"
    return "application/octet-stream"


def _from_ai_payload(
    payload: AiImportPayload,
    *,
    provider: str,
    warnings: list[str] | None = None,
) -> ImportPreview:
    merged = list(warnings or [])
    merged.extend(w for w in payload.warnings if w not in merged)
    if AI_CHECK_WARNING not in merged:
        merged.append(AI_CHECK_WARNING)
    return ImportPreview(
        provider=provider,
        title=payload.title,
        artist=payload.artist,
        original_key=payload.original_key,
        default_key=payload.original_key,
        bpm=None,
        meter=None,
        chordpro_content=fix_chordpro_content(payload.chordpro_content),
        source_url=None,
        warnings=merged,
        confidence="medium",
    )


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
