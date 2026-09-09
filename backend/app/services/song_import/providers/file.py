"""Импорт из PDF, Word и фото."""

from __future__ import annotations

import re

from app.services.song_import.converters.chord_sheet import convert_chord_sheet
from app.services.song_import.types import ImportConfidence, ImportPreview

_NO_CHORDS = "Аккорды не распознаны"
AI_MANUAL_WARNING = "Не удалось распознать автоматически. Оформите Team или правьте вручную."
AI_CHECK_WARNING = "Распознано AI — проверьте вручную."


def title_from_filename(original_name: str) -> str:
    """Имя файла без расширения как заголовок по умолчанию."""
    base = original_name.strip().replace("\\", "/").split("/")[-1]
    if "." in base:
        base = base.rsplit(".", 1)[0]
    cleaned = re.sub(r"[_\-]+", " ", base).strip()
    return cleaned or "Без названия"


def parse_extracted_text(
    raw_text: str,
    *,
    provider: str,
    title_hint: str | None = None,
) -> ImportPreview:
    """Rule-based разбор извлечённого текста."""
    title = title_hint or "Без названия"
    converted = convert_chord_sheet(raw_text, title=title)
    confidence = confidence_from_result(converted.warnings, converted.content)
    return ImportPreview(
        provider=provider,
        title=title,
        artist=None,
        original_key=converted.detected_key,
        default_key=converted.detected_key,
        bpm=None,
        meter=None,
        chordpro_content=converted.content,
        source_url=None,
        warnings=list(converted.warnings),
        confidence=confidence,
    )


def confidence_from_result(warnings: list[str], content: str) -> ImportConfidence:
    """Оценивает уверенность разбора по предупреждениям и наличию аккордов в ChordPro."""
    has_chords = bool(re.search(r"\[[A-G]", content))
    if not has_chords or any(_NO_CHORDS in w for w in warnings):
        return "low"
    if warnings:
        return "medium"
    return "high"


def needs_ai_fallback(preview: ImportPreview) -> bool:
    """True, если rule-based результат слабый и нужен AI."""
    if preview.confidence == "low":
        return True
    return any(_NO_CHORDS in w for w in preview.warnings)
