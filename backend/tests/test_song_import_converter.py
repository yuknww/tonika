"""Тесты конвертера chord sheet → ChordPro."""

from __future__ import annotations

from app.services.song_import.converters.chord_sheet import convert_chord_sheet
from app.services.song_import.converters.normalize import normalize_chord, normalize_key
from tests.fixtures.song_import_samples import FONKI_LYRICS, HOLYCHORDS_SHEET, KG_MUSIC_SHEET


def test_normalize_h_to_b() -> None:
    assert normalize_chord("H") == "B"
    assert normalize_chord("H7") == "B7"
    assert normalize_chord("Hm") == "Bm"
    assert normalize_chord("F#/H") == "F#/B"
    assert normalize_key("H") == "B"
    assert normalize_key("F#") == "F#"


def test_holychords_sheet_has_chords() -> None:
    result = convert_chord_sheet(HOLYCHORDS_SHEET, title="Сад из развалин", key="C")
    assert "[C]" in result.content
    assert "[F/C]" in result.content
    assert "[Am]" in result.content
    assert "Тщетно" in result.content
    assert "# Куплет 1" in result.content or "# Куплет" in result.content
    assert "# Припев" in result.content
    assert "{title: Сад из развалин}" in result.content
    assert "{key: C}" in result.content


def test_kg_music_normalizes_h_chords() -> None:
    result = convert_chord_sheet(KG_MUSIC_SHEET, key="F#")
    assert "[B]" in result.content
    assert "[H]" not in result.content
    assert "[F#]" in result.content
    assert "[D#m]" in result.content
    assert "{key: F#}" in result.content


def test_fonki_lyrics_only_warns() -> None:
    result = convert_chord_sheet(FONKI_LYRICS)
    assert "Тщетно" in result.content
    assert any("Аккорды не распознаны" in w for w in result.warnings)


def test_holychords_sheet_warns_approximate_alignment() -> None:
    result = convert_chord_sheet(HOLYCHORDS_SHEET, title="Сад из развалин", key="C")
    assert any("Аккорды могут сместиться" in w for w in result.warnings)


def test_aligned_short_line_no_alignment_warning() -> None:
    result = convert_chord_sheet(
        "        C             G\nТщетно искал чем сердце\n",
    )
    assert not any("Аккорды могут сместиться" in w for w in result.warnings)


def test_merge_chord_positions() -> None:
    result = convert_chord_sheet(
        "        C             G\nТщетно искал чем сердце\n",
    )
    assert "[C]" in result.content
    assert "[G]" in result.content
    assert "Тщетно" in result.content


def test_merge_spaces_between_adjacent_chords() -> None:
    result = convert_chord_sheet(
        "                           H             F#\nЧто тают, как сон\n",
    )
    assert "[B]Что" in result.content
    assert "[F#]сон" in result.content
    assert "[B][F#]" not in result.content.replace(" ", "")


def test_holychords_no_midword_chord_split() -> None:
    result = convert_chord_sheet(HOLYCHORDS_SHEET)
    assert "славо [Am]" not in result.content
    assert "славо[Am]" not in result.content
    assert "[F/C]сердце" in result.content or "сердце [F/C]" in result.content


def test_merge_space_before_chord_after_letter() -> None:
    result = convert_chord_sheet(
        "        H               F#             H             F#\n"
        "Тщетно искал, чем сердце наполнить\n",
    )
    assert " [B]" in result.content
    assert "[B][F#]" not in result.content
