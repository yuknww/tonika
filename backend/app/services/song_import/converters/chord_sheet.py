"""Конвертация «аккорды над текстом» в ChordPro."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.services.song_import.converters.normalize import normalize_chord, normalize_key

# Токен аккорда: root A–G или H + optional #/b + quality + optional /bass
CHORD_TOKEN = re.compile(
    r"(?:^|[\s|])"
    r"([A-GH][#b]?"
    r"(?:maj|min|m|M|dim|aug|sus|add|no|°|ø|\d+)*"
    r"(?:/[A-GH][#b]?)?"
    r")"
)

# Строка содержит только аккорды, пробелы и разделители (m — минор)
_CHORD_ONLY = re.compile(r"^[\s|A-GH#a-gmM0-9/°ø+.\-]+$")

_SECTION = re.compile(
    r"^\s*(?:"
    r"(?:\d+\s*)?(куплет|припев|бридж|bridge|intro|интро|вступление|проигрыш|концовка|outro)"
    r"|(\d+)\s*(?:куплет|бридж|bridge)"
    r")\s*:?\s*(?:\(x?\d+\)|\(x\d+\)|\(\d+\s*раза?\))?\s*$",
    re.IGNORECASE,
)

_CHORD_ALIGNMENT_WARNING = "Аккорды могут сместиться — проверьте превью."

_SECTION_LABELS: dict[str, str] = {
    "куплет": "Куплет",
    "припев": "Припев",
    "бридж": "Бридж",
    "bridge": "Бридж",
    "intro": "Вступление",
    "интро": "Вступление",
    "вступление": "Вступление",
    "проигрыш": "Проигрыш",
    "концовка": "Концовка",
    "outro": "Концовка",
}


@dataclass
class ChordSheetResult:
    """Результат конвертации chord sheet в ChordPro."""

    content: str
    detected_key: str | None = None
    warnings: list[str] = field(default_factory=list)


def convert_chord_sheet(
    raw: str,
    *,
    title: str | None = None,
    key: str | None = None,
) -> ChordSheetResult:
    """Преобразует моноширинный chord sheet в ChordPro-текст."""
    lines = raw.replace("\r\n", "\n").split("\n")
    output: list[str] = []
    warnings: list[str] = []
    pending_section: str | None = None

    norm_key = normalize_key(key)
    if norm_key:
        output.append(f"{{key: {norm_key}}}")
    if title:
        output.append(f"{{title: {title}}}")

    approximate_merges = 0

    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        i += 1

        if not line.strip():
            if output and output[-1] != "":
                output.append("")
            continue

        section = _parse_section_header(line)
        if section is not None:
            pending_section = section
            output.append(f"# {section}")
            continue

        if _is_chord_line(line):
            lyric = ""
            if i < len(lines):
                next_line = lines[i].rstrip()
                if (
                    next_line.strip()
                    and not _is_chord_line(next_line)
                    and _parse_section_header(next_line) is None
                ):
                    lyric = next_line
                    i += 1

            if lyric:
                if _chord_line_needs_approximate_merge(line, lyric):
                    approximate_merges += 1
                merged = _merge_chord_lyric_line(line, lyric)
                output.append(merged)
            else:
                chords = _extract_chords(line)
                if chords:
                    chord_str = " ".join(f"[{c}]" for c in chords)
                    label = pending_section or "Вступление"
                    if pending_section is None:
                        output.append(f"# {label}")
                        pending_section = label
                    output.append(chord_str)
                else:
                    output.append(line.strip())
            pending_section = None
            continue

        # Только текст (без аккордов над строкой)
        output.append(line.strip())

    # Убираем лишние пустые строки в конце
    while output and output[-1] == "":
        output.pop()

    content = "\n".join(output)
    if not _has_chords(content):
        warnings.append("Аккорды не распознаны — проверьте текст или добавьте вручную.")
    if approximate_merges > 0:
        warnings.append(_CHORD_ALIGNMENT_WARNING)

    return ChordSheetResult(content=content, detected_key=norm_key, warnings=warnings)


def _parse_section_header(line: str) -> str | None:
    """Распознаёт заголовок секции («1 куплет:», «Припев:»)."""
    stripped = line.strip()
    if not stripped.endswith(":") and ":" not in stripped:
        # «Припев: 2 раза» или «Бридж: (x2)»
        m = _SECTION.match(stripped)
    else:
        m = _SECTION.match(stripped.rstrip(":").split(":")[0] + ":")
    if m is None:
        # Повторная попытка для «1 куплет:»
        m = _SECTION.match(stripped)
    if m is None:
        return None

    kind = (m.group(1) or "куплет").lower()
    num = m.group(2)
    label = _SECTION_LABELS.get(kind, kind.capitalize())
    if num:
        return f"{label} {num}"
    # «1 Бридж» в тексте
    num_prefix = re.match(r"^(\d+)\s+", stripped, re.IGNORECASE)
    if num_prefix and kind in ("бридж", "bridge", "куплет"):
        return f"{label} {num_prefix.group(1)}"
    return label


def _is_chord_line(line: str) -> bool:
    """True, если строка — линия аккордов (не текст песни)."""
    stripped = line.strip()
    if not stripped:
        return False
    if not _CHORD_ONLY.match(stripped):
        return False
    return bool(_extract_chords(stripped))


def _extract_chords(line: str) -> list[str]:
    """Извлекает аккорды из строки с сохранением порядка."""
    chords: list[str] = []
    for m in CHORD_TOKEN.finditer(line):
        raw = m.group(1)
        if raw:
            chords.append(normalize_chord(raw))
    return chords


def _chord_line_needs_approximate_merge(chord_line: str, lyric_line: str) -> bool:
    """True, если ширина строки аккордов не совпадает с текстом — позиции будут примерными."""
    placements = list(CHORD_TOKEN.finditer(chord_line))
    if not placements:
        return False
    lyric = lyric_line.rstrip()
    first_col = placements[0].start(1)
    last_end = max(m.end(1) for m in placements)
    span = max(last_end - first_col, 1)
    return last_end > len(lyric) * 1.15 or span >= len(lyric)


def _merge_chord_lyric_line(chord_line: str, lyric_line: str) -> str:
    """Склеивает строку аккордов и текста в ChordPro по позициям символов."""
    placements: list[tuple[int, int, str]] = []
    for m in CHORD_TOKEN.finditer(chord_line):
        raw = m.group(1)
        if raw:
            placements.append((m.start(1), m.end(1), normalize_chord(raw)))

    if not placements:
        return lyric_line.strip()

    lyric = lyric_line.rstrip()
    word_spans = [(m.start(), m.end()) for m in re.finditer(r"\S+", lyric)]
    if not word_spans:
        return lyric

    first_col = placements[0][0]
    last_end = max(end for _start, end, _ch in placements)
    span = max(last_end - first_col, 1)

    # Широкая строка аккордов (HolyChords и др.): позиции символов не совпадают с текстом.
    wide_line = _chord_line_needs_approximate_merge(chord_line, lyric_line)

    insert_at: dict[int, list[str]] = {}
    n_words = len(word_spans)
    n_chords = len(placements)

    if wide_line and n_words >= 7:
        for col, _end, chord in placements:
            word_idx = _round_pos((col + first_col / 2) / max(last_end, 1) * (n_words - 1))
            word_idx = min(max(word_idx, 0), n_words - 1)
            char_pos = word_spans[word_idx][0]
            insert_at.setdefault(char_pos, []).append(chord)
    elif wide_line and n_words >= 5:
        lo = max(0, _round_pos((n_words - n_chords) * first_col / max(last_end, 1)))
        if n_words >= n_chords + 2 and lo < 1:
            lo = 1
        hi = n_words - 1
        for i, (_col, _end, chord) in enumerate(placements):
            if n_chords == 1:
                word_idx = min(lo, hi)
            else:
                word_idx = _round_pos(lo + i * (hi - lo) / (n_chords - 1))
            word_idx = min(max(word_idx, 0), n_words - 1)
            char_pos = word_spans[word_idx][0]
            insert_at.setdefault(char_pos, []).append(chord)
    else:
        scale = max(len(lyric) - 1, 0) / span
        for col, _end, chord in placements:
            target = _round_pos((col - first_col) * scale)
            target = min(max(target, 0), len(lyric) - 1)
            char_pos = _snap_to_word_start(word_spans, target)
            insert_at.setdefault(char_pos, []).append(chord)

    parts: list[str] = []
    for i, ch in enumerate(lyric):
        if i in insert_at:
            for chord in insert_at[i]:
                if parts and _needs_space_before_chord(parts[-1]):
                    parts.append(" ")
                parts.append(f"[{chord}]")
        parts.append(ch)

    return "".join(parts).strip()


def _round_pos(value: float) -> int:
    """Округление позиции: 2.5 → 3 (в отличие от banker's round в round())."""
    return int(value + 0.5)


def _snap_to_word_start(word_spans: list[tuple[int, int]], char_pos: int) -> int:
    """Возвращает позицию начала слова для вставки аккорда (без разрыва слова)."""
    for start, end in word_spans:
        if start <= char_pos < end:
            return start
        if char_pos < start:
            return start
    return word_spans[-1][0]


def _needs_space_before_chord(previous: str) -> bool:
    """Нужен пробел перед [аккорд], если он прилипает к букве или другому аккорду."""
    if not previous:
        return False
    if previous.endswith("]"):
        return True
    last = previous[-1]
    return last.isalnum() or last in "а-яА-ЯёЁ"


def _has_chords(content: str) -> bool:
    """Проверяет наличие инлайн-аккордов в ChordPro."""
    return bool(re.search(r"\[[A-G]", content))
