"""Типы результата импорта песни."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

ImportConfidence = Literal["high", "medium", "low"]


@dataclass
class ImportPreview:
    """Предпросмотр импорта перед сохранением в базу."""

    provider: str | None
    title: str
    artist: str | None
    original_key: str | None
    default_key: str | None
    bpm: int | None
    meter: str | None
    chordpro_content: str
    source_url: str | None
    warnings: list[str] = field(default_factory=list)
    confidence: ImportConfidence = "medium"
