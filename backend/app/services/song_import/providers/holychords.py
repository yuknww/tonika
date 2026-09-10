"""Провайдер HolyChords."""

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

_URL_PATTERN = re.compile(r"https?://(?:www\.)?holychords\.pro/\d+", re.IGNORECASE)


def can_handle(url: str) -> bool:
    """Подходит ли ссылка провайдеру: страница песни на holychords.pro."""
    return _URL_PATTERN.search(url) is not None


async def parse_url(url: str) -> ImportPreview:
    """Скачивает страницу HolyChords и собирает предпросмотр с аккордами."""
    html = await fetch_url(url)
    blocks = extract_pre_blocks(html)
    sheet = pick_chord_sheet_block(blocks)
    if sheet is None:
        msg = "Не найден текст песни на странице HolyChords"
        raise ValueError(msg)

    page_title = extract_title_from_html(html) or "Без названия"
    title, artist = extract_meta_after_pipe(page_title)

    converted = convert_chord_sheet(sheet, title=title)
    warnings = list(converted.warnings)

    return ImportPreview(
        provider="holychords",
        title=title,
        artist=artist,
        original_key=converted.detected_key,
        default_key=converted.detected_key,
        bpm=None,
        meter=None,
        chordpro_content=converted.content,
        source_url=url,
        warnings=warnings,
        confidence="high" if converted.content else "low",
    )
