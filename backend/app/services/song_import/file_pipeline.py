"""Импорт из файла: PDF/DOCX — извлечение текста и rule-based разбор, фото — только AI.

AI-fallback для документов и распознавание фото зависят от тарифа (`ai_song_import`) и
серверного флага `ai_import_enabled`. Проверка тарифа идёт через фасад `billing`, который
делегирует вызов владельцу, — тесты подменяют `billing.limits.feature_enabled`, и подмена
действует и на внутрипакетные вызовы (`require_feature`).
"""

from __future__ import annotations

import uuid

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import PermissionDeniedError, ValidationError
from app.core.import_files import ImportFileKind
from app.services import billing
from app.services.song_import import rate_limit
from app.services.song_import.ai.client import AiImportClient
from app.services.song_import.extractors import extract_docx_text, extract_pdf_text
from app.services.song_import.mappers import from_ai_payload, with_warning
from app.services.song_import.providers.file import (
    AI_CHECK_WARNING,
    AI_MANUAL_WARNING,
    needs_ai_fallback,
    parse_extracted_text,
)
from app.services.song_import.types import ImportPreview


class FilePreviewPipeline:
    """Предпросмотр песни из загруженного файла."""

    def __init__(self, db: AsyncSession, redis: Redis, ai: AiImportClient) -> None:
        self._db = db
        self._redis = redis
        self._ai = ai

    async def preview_document(
        self,
        *,
        team_id: uuid.UUID,
        kind: ImportFileKind,
        data: bytes,
        title_hint: str,
    ) -> ImportPreview:
        """PDF/DOCX: извлечь текст, разобрать правилами, при слабом результате — AI.

        Raises:
            ValidationError: текст не извлёкся или AI вернул ошибку.
        """
        raw_text = extract_pdf_text(data) if kind == "pdf" else extract_docx_text(data)
        if not raw_text.strip():
            raise ValidationError("Не удалось извлечь текст из файла")

        preview = parse_extracted_text(raw_text, provider=kind, title_hint=title_hint)
        if not needs_ai_fallback(preview):
            return preview

        if not await self._ai_available(team_id):
            return with_warning(preview, AI_MANUAL_WARNING)

        return await self._run_ai_text(
            team_id=team_id,
            raw_text=raw_text,
            title_hint=title_hint,
            provider="ai",
            base_warnings=preview.warnings,
        )

    async def preview_photo(
        self,
        *,
        team_id: uuid.UUID,
        data: bytes,
        content_type: str,
        title_hint: str,
    ) -> ImportPreview:
        """Фото: распознавание только через AI.

        Raises:
            PermissionDeniedError: тариф без AI-импорта.
            ValidationError: AI выключен на сервере или вернул ошибку.
        """
        if not await billing.feature_enabled(self._db, team_id=team_id, feature="ai_song_import"):
            raise PermissionDeniedError("Импорт фото — на тарифе Team")
        if not get_settings().ai_import_enabled:
            raise ValidationError("AI-импорт отключён на сервере")

        await rate_limit.check_ai_rate_limit(self._redis, team_id=team_id)
        try:
            payload = await self._ai.parse_image(
                image_bytes=data, content_type=content_type, title_hint=title_hint
            )
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc
        return from_ai_payload(payload, provider="photo")

    async def _ai_available(self, team_id: uuid.UUID) -> bool:
        """AI разрешён тарифом команды и включён на сервере."""
        allowed = await billing.feature_enabled(self._db, team_id=team_id, feature="ai_song_import")
        return allowed and get_settings().ai_import_enabled

    async def _run_ai_text(
        self,
        *,
        team_id: uuid.UUID,
        raw_text: str,
        title_hint: str,
        provider: str,
        base_warnings: list[str],
    ) -> ImportPreview:
        await rate_limit.check_ai_rate_limit(self._redis, team_id=team_id)
        try:
            payload = await self._ai.parse_text(raw_text=raw_text, title_hint=title_hint)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

        warnings = list(base_warnings)
        warnings.extend(payload.warnings)
        if AI_CHECK_WARNING not in warnings:
            warnings.append(AI_CHECK_WARNING)
        return from_ai_payload(payload, provider=provider, warnings=warnings)
