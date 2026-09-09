"""Импорт из произвольного текста (вставка из буфера)."""

from __future__ import annotations

from app.services.song_import.converters.chord_sheet import convert_chord_sheet
from app.services.song_import.types import ImportConfidence, ImportPreview


def parse_text(raw_text: str, *, title: str | None = None) -> ImportPreview:
    """Собирает предпросмотр из вставленного текста (rule-based, без сети)."""
    converted = convert_chord_sheet(raw_text, title=title or "Без названия")
    confidence: ImportConfidence = "high" if not converted.warnings else "medium"
    return ImportPreview(
        provider="paste",
        title=title or "Без названия",
        artist=None,
        original_key=converted.detected_key,
        default_key=converted.detected_key,
        bpm=None,
        meter=None,
        chordpro_content=converted.content,
        source_url=None,
        warnings=converted.warnings,
        confidence=confidence,
    )
