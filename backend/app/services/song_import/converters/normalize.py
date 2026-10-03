"""Нормализация аккордов при импорте (русская нотация H → B)."""

from __future__ import annotations

import re

# H в начале или после слэша (не путать с Hm как часть слова — только аккорды)
_H_ROOT = re.compile(r"(^|/)H(?![a-zA-G])")


def normalize_chord(chord: str) -> str:
    """Приводит аккорд к нотации A–G (H → B для русских сайтов)."""
    trimmed = chord.strip()
    if not trimmed:
        return trimmed
    if trimmed[0] == "H":
        trimmed = "B" + trimmed[1:]
    return _H_ROOT.sub(r"\1B", trimmed)


def normalize_key(key: str | None) -> str | None:
    """Нормализует тональность (H → B)."""
    if key is None:
        return None
    trimmed = key.strip()
    if not trimmed:
        return None
    if trimmed.startswith("H") and (len(trimmed) == 1 or trimmed[1] in "#bm"):
        return "B" + trimmed[1:]
    return trimmed
