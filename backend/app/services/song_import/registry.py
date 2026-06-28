"""Реестр провайдеров импорта по URL."""

from __future__ import annotations

from collections.abc import Callable, Coroutine
from typing import Any

from app.services.song_import.providers import fonki, holychords, kg_music
from app.services.song_import.types import ImportPreview

UrlProvider = tuple[Callable[[str], bool], Callable[[str], Coroutine[Any, Any, ImportPreview]]]

_PROVIDERS: list[UrlProvider] = [
    (holychords.can_handle, holychords.parse_url),
    (kg_music.can_handle, kg_music.parse_url),
    (fonki.can_handle, fonki.parse_url),
]


def find_url_provider(url: str) -> UrlProvider | None:
    """Возвращает провайдер для URL или None."""
    for can_handle, parse_url in _PROVIDERS:
        if can_handle(url):
            return (can_handle, parse_url)
    return None
