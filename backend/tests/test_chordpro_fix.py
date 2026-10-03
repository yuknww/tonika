"""Тесты постобработки ChordPro."""

from __future__ import annotations

from app.services.song_import.converters.chordpro_fix import fix_chordpro_content


def test_fix_glued_chord_line() -> None:
    assert fix_chordpro_content("BbGm") == "[Bb] [Gm]"


def test_fix_merged_bracket_chord() -> None:
    assert fix_chordpro_content("не [BbGm]гу") == "не [Bb] [Gm]гу"


def test_fix_adjacent_brackets() -> None:
    assert fix_chordpro_content("не [Bb][Gm]гу") == "не [Bb] [Gm]гу"


def test_preserves_chord_inside_word() -> None:
    assert fix_chordpro_content("не [Bb]мо[Gm]гу") == "не [Bb]мо[Gm]гу"
    assert fix_chordpro_content("Благо[H7]дарю") == "Благо[B7]дарю"


def test_preserves_single_chord() -> None:
    assert fix_chordpro_content("[Am7]Текст") == "[Am7]Текст"
    assert fix_chordpro_content("F/C") == "[F/C]"


def test_preserves_directives() -> None:
    content = "# Куплет\n{key: C}\n[C]Строка"
    assert fix_chordpro_content(content) == content
