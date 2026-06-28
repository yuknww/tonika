"""Извлечение текста из HTML."""

from __future__ import annotations

import html
import re
from html.parser import HTMLParser


class _PreCollector(HTMLParser):
    """Собирает содержимое всех <pre> на странице."""

    def __init__(self) -> None:
        super().__init__()
        self._in_pre = False
        self.blocks: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "pre":
            self._in_pre = True
            self._current: list[str] = []

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "pre" and self._in_pre:
            self._in_pre = False
            text = html.unescape("".join(self._current)).strip()
            if text:
                self.blocks.append(text)

    def handle_data(self, data: str) -> None:
        if self._in_pre:
            self._current.append(data)


def extract_pre_blocks(html_text: str) -> list[str]:
    """Возвращает текстовые блоки из тегов <pre>."""
    parser = _PreCollector()
    parser.feed(html_text)
    return parser.blocks


def pick_chord_sheet_block(blocks: list[str]) -> str | None:
    """Выбирает pre-блок с аккордами (самый длинный с типичными маркерами)."""
    if not blocks:
        return None

    scored: list[tuple[int, str]] = []
    for block in blocks:
        score = len(block)
        lower = block.lower()
        if "куплет" in lower or "припев" in lower or "verse" in lower:
            score += 500
        if re.search(r"[A-GH][#b]?(?:m|M|\d|/)", block):
            score += 300
        scored.append((score, block))

    scored.sort(key=lambda item: item[0], reverse=True)
    return scored[0][1]


def extract_title_from_html(html_text: str) -> str | None:
    """Пытается извлечь название из <title> или <h1>."""
    title_match = re.search(r"<title[^>]*>([^<]+)</title>", html_text, re.IGNORECASE)
    if title_match:
        raw = html.unescape(title_match.group(1)).strip()
        # «Сад из развалин | Слова | …» → первая часть
        return raw.split("|")[0].strip() or None

    h1_match = re.search(r"<h1[^>]*>([^<]+)</h1>", html_text, re.IGNORECASE)
    if h1_match:
        return html.unescape(h1_match.group(1)).strip() or None
    return None


def extract_meta_after_pipe(title: str) -> tuple[str, str | None]:
    """Разбирает «Название | Артист | …» из title."""
    parts = [p.strip() for p in title.split("|") if p.strip()]
    if len(parts) >= 2:
        return parts[0], parts[1]
    return title, None
