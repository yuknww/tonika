"""Постобработка ChordPro после AI-импорта: разлепление склеенных аккордов."""

from __future__ import annotations

import re

from app.services.song_import.converters.chord_sheet import _is_chord_line
from app.services.song_import.converters.normalize import normalize_chord

# Один аккорд с начала строки (для «BbGm», «CF/C» без пробелов).
_GLUE_CHORD = re.compile(
    r"([A-GH][#b]?"
    r"(?:maj|min|dim|aug|sus|add|no|°|ø|\d+|m|M)*"
    r"(?:/[A-GH][#b]?)?)",
)

_BRACKETED = re.compile(r"\[([^\]]+)\]")


def fix_chordpro_content(content: str) -> str:
    """Исправляет типичные ошибки AI: BbGm, [BbGm], [Bb][Gm] без пробелов."""
    lines = content.replace("\r\n", "\n").split("\n")
    fixed = [_fix_line(line) for line in lines]
    return "\n".join(fixed)


def _fix_line(line: str) -> str:
    stripped = line.strip()
    if not stripped:
        return line
    if stripped.startswith("{") or stripped.startswith("#"):
        return line

    if _is_chord_line(stripped) and "[" not in stripped:
        chords = _split_glued_chords(stripped)
        if chords:
            return " ".join(f"[{c}]" for c in chords)

    return _fix_inline_brackets(line)


def _fix_inline_brackets(line: str) -> str:
    def repl(match: re.Match[str]) -> str:
        inner = match.group(1).strip()
        if not inner:
            return match.group(0)
        parts = _split_glued_chords(inner)
        if len(parts) <= 1:
            return f"[{normalize_chord(inner)}]"
        return " ".join(f"[{c}]" for c in parts)

    result = _BRACKETED.sub(repl, line)
    result = re.sub(r"\]\[", "] [", result)
    # Аккорд может стоять внутри слова перед слогом; пробел изменил бы сам текст.
    return result


def _split_glued_chords(text: str) -> list[str]:
    """Разбирает «BbGm» → ['Bb', 'Gm']."""
    s = text.strip()
    if not s:
        return []

    chords: list[str] = []
    pos = 0
    while pos < len(s):
        if s[pos].isspace() or s[pos] == "|":
            pos += 1
            continue
        m = _GLUE_CHORD.match(s, pos)
        if m is None:
            break
        raw = m.group(1)
        if not raw:
            break
        chords.append(normalize_chord(raw))
        pos += len(raw)

    return chords
