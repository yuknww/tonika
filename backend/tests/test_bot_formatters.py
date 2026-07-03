"""Тесты форматирования сообщений Telegram-бота."""

from __future__ import annotations

from datetime import UTC, datetime

from app.bot.formatters import (
    _esc,
    announce_event_created,
    fmt_datetime,
    fmt_time,
    group_day_before_message,
    group_rehearsal_2h_message,
)


def test_fmt_datetime_converts_utc_to_moscow() -> None:
    """UTC 08:00 → 11:00 MSK (летнее время)."""
    dt = datetime(2026, 6, 28, 8, 0, tzinfo=UTC)
    assert fmt_datetime(dt) == "28 июн, 11:00"


def test_fmt_time_converts_utc_to_moscow() -> None:
    dt = datetime(2026, 6, 28, 8, 0, tzinfo=UTC)
    assert fmt_time(dt) == "11:00"


def test_announce_event_created_uses_moscow_time_and_html() -> None:
    dt = datetime(2026, 6, 28, 8, 0, tzinfo=UTC)
    text = announce_event_created(
        event_title="Воскресное служение",
        service_datetime=dt,
        location="Церковь",
    )
    assert "28 июн, 11:00" in text
    assert "<b>Новое служение:</b> Воскресное служение" in text
    assert "📍 Церковь" in text


def test_esc_html_special_chars() -> None:
    assert _esc("A & B <script>") == "A &amp; B &lt;script&gt;"


def test_group_day_before_service_with_songs() -> None:
    dt = datetime(2026, 7, 4, 8, 0, tzinfo=UTC)
    text = group_day_before_message(
        event_title="Воскресное служение",
        service_datetime=dt,
        is_rehearsal=False,
        location="Церковь",
        song_titles=["Славь", "A & B"],
    )
    assert "<b>Завтра служение</b>" in text
    assert "Поём:" in text
    assert "• Славь" in text
    assert "• A &amp; B" in text
    assert "📍 Церковь" in text


def test_group_day_before_rehearsal() -> None:
    dt = datetime(2026, 7, 4, 8, 0, tzinfo=UTC)
    text = group_day_before_message(
        event_title="Репетиция",
        service_datetime=dt,
        is_rehearsal=True,
        location=None,
        song_titles=None,
    )
    assert "<b>Завтра репетиция</b>" in text
    assert "Поём:" not in text


def test_group_rehearsal_2h_message() -> None:
    dt = datetime(2026, 7, 3, 8, 0, tzinfo=UTC)
    text = group_rehearsal_2h_message(
        event_title="Репетиция",
        prep_datetime=dt,
        is_rehearsal=True,
        location="Зал",
    )
    assert "<b>Репетиция через 2 часа</b>" in text
    assert "11:00" in text
    assert "📍 Зал" in text
