"""Тесты форматирования дат в Telegram-боте."""

from __future__ import annotations

from datetime import UTC, datetime

from app.bot.formatters import announce_event_created, fmt_datetime, fmt_time


def test_fmt_datetime_converts_utc_to_moscow() -> None:
    """UTC 08:00 → 11:00 MSK (летнее время)."""
    dt = datetime(2026, 6, 28, 8, 0, tzinfo=UTC)
    assert fmt_datetime(dt) == "28 июн, 11:00"


def test_fmt_time_converts_utc_to_moscow() -> None:
    dt = datetime(2026, 6, 28, 8, 0, tzinfo=UTC)
    assert fmt_time(dt) == "11:00"


def test_announce_event_created_uses_moscow_time() -> None:
    dt = datetime(2026, 6, 28, 8, 0, tzinfo=UTC)
    text = announce_event_created(event_title="Воскресное служение", service_datetime=dt)
    assert "28 июн, 11:00" in text
    assert "Воскресное служение" in text
