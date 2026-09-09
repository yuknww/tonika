"""Провайдер Fonki (текст без аккордов в публичном виде)."""

from __future__ import annotations

import re

from app.integrations.http_fetch import fetch_url
from app.services.song_import.converters.chord_sheet import convert_chord_sheet
from app.services.song_import.html_utils import (
    extract_meta_after_pipe,
    extract_pre_blocks,
    extract_title_from_html,
    pick_chord_sheet_block,
)
from app.services.song_import.types import ImportPreview

_FONKI_CHORDS_WARNING = (
    "Аккорды на Fonki недоступны — добавьте вручную или импортируйте с HolyChords/KG-Music"
)

_URL_PATTERN = re.compile(r"https?://(?:www\.)?fonki\.pro/minus/\d+", re.IGNORECASE)


def can_handle(url: str) -> bool:
    """Подходит ли ссылка провайдеру: страница минуса на fonki.pro."""
    return _URL_PATTERN.search(url) is not None


async def parse_url(url: str) -> ImportPreview:
    """Скачивает страницу Fonki и собирает предпросмотр (текст без аккордов, `confidence=low`)."""
    html = await fetch_url(url)
    blocks = extract_pre_blocks(html)
    sheet = pick_chord_sheet_block(blocks)
    if sheet is None:
        msg = "Не найден текст песни на странице Fonki"
        raise ValueError(msg)

    page_title = extract_title_from_html(html) or "Без названия"
    # «Слово жизни Music - Сад из развалин | …»
    title_part = page_title.split("|")[0].strip()
    artist: str | None
    if " - " in title_part:
        artist, title = title_part.split(" - ", 1)
        artist = artist.strip()
        title = title.strip()
    else:
        title, artist = extract_meta_after_pipe(page_title)

    converted = convert_chord_sheet(sheet, title=title)
    warnings = list(converted.warnings)
    warnings.append(_FONKI_CHORDS_WARNING)

    return ImportPreview(
        provider="fonki",
        title=title,
        artist=artist,
        original_key=converted.detected_key,
        default_key=converted.detected_key,
        bpm=None,
        meter=None,
        chordpro_content=converted.content,
        source_url=url,
        warnings=warnings,
        confidence="low",
    )
