"""Преобразования результатов импорта: ответ AI → `ImportPreview`, `ImportPreview` → схема ответа.

Чистые функции без I/O; здесь же — единое место, где к результату AI добавляется
предупреждение «проверьте вручную».
"""

from __future__ import annotations

from dataclasses import replace

from app.schemas.song_import import SongImportPreviewRead
from app.services.song_import.ai.client import AiImportPayload
from app.services.song_import.converters.chordpro_fix import fix_chordpro_content
from app.services.song_import.converters.normalize import normalize_key
from app.services.song_import.providers.file import AI_CHECK_WARNING
from app.services.song_import.types import ImportPreview


def from_ai_payload(
    payload: AiImportPayload,
    *,
    provider: str,
    warnings: list[str] | None = None,
) -> ImportPreview:
    """Собирает предпросмотр из ответа AI, дописывая его предупреждения и «проверьте вручную»."""
    merged = list(warnings or [])
    merged.extend(w for w in payload.warnings if w not in merged)
    if AI_CHECK_WARNING not in merged:
        merged.append(AI_CHECK_WARNING)
    original_key = normalize_key(payload.original_key)
    return ImportPreview(
        provider=provider,
        title=payload.title,
        artist=payload.artist,
        original_key=original_key,
        default_key=original_key,
        bpm=None,
        meter=None,
        chordpro_content=fix_chordpro_content(payload.chordpro_content),
        source_url=None,
        warnings=merged,
        confidence="low" if provider == "photo" and payload.warnings else payload.confidence,
    )


def with_warning(preview: ImportPreview, warning: str) -> ImportPreview:
    """Копия предпросмотра с добавленным предупреждением (без дубликатов)."""
    if warning in preview.warnings:
        return preview
    return replace(preview, warnings=[*preview.warnings, warning])


def preview_to_read(preview: ImportPreview) -> SongImportPreviewRead:
    """Схема ответа API из внутреннего предпросмотра."""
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
