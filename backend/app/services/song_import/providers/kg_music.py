"""Провайдер KG-Music."""

from __future__ import annotations

import re

from app.integrations.http_fetch import fetch_url
from app.services.song_import.converters.chord_sheet import convert_chord_sheet
from app.services.song_import.converters.normalize import normalize_key
from app.services.song_import.html_utils import (
    extract_pre_blocks,
    extract_title_from_html,
    pick_chord_sheet_block,
)
from app.services.song_import.types import ImportPreview

_URL_PATTERN = re.compile(r"https?://(?:www\.)?kg-music\.club/songs/[\w-]+", re.IGNORECASE)
_KEY_PATTERN = re.compile(r"Key:\s*([A-GH][#b]?)", re.IGNORECASE)


def can_handle(url: str) -> bool:
    """Подходит ли ссылка провайдеру: страница песни на kg-music.club."""
    return _URL_PATTERN.search(url) is not None


async def parse_url(url: str) -> ImportPreview:
    """Скачивает страницу KG-Music и собирает предпросмотр: аккорды, тональность, артист."""
    html = await fetch_url(url)
    blocks = extract_pre_blocks(html)
    sheet = pick_chord_sheet_block(blocks)
    if sheet is None:
        msg = "Не найден текст песни на странице KG-Music"
        raise ValueError(msg)

    page_title = extract_title_from_html(html) or "Без названия"
    title = page_title.split("|")[0].strip() if "|" in page_title else page_title.strip()

    key_match = _KEY_PATTERN.search(html)
    song_key = normalize_key(key_match.group(1)) if key_match else None

    artist_match = re.search(r"Артист:\s*([^<\n]+)", html, re.IGNORECASE)
    artist = artist_match.group(1).strip() if artist_match else None

    converted = convert_chord_sheet(sheet, title=title, key=song_key)
    warnings = list(converted.warnings)

    return ImportPreview(
        provider="kg_music",
        title=title,
        artist=artist,
        original_key=song_key,
        default_key=song_key,
        bpm=None,
        meter=None,
        chordpro_content=converted.content,
        source_url=url,
        warnings=warnings,
        confidence="high",
    )
