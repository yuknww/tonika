"""Сообщения в групповой чат команды: объявления и общие напоминания."""

from __future__ import annotations

from datetime import datetime

from app.bot.formatters.text import esc, fmt_datetime, fmt_time, location_line


def announce_event_created(
    *,
    event_title: str,
    service_datetime: datetime,
    location: str | None = None,
) -> str:
    """Объявление команде: новое служение."""
    lines = [
        f"🎵 <b>Новое служение:</b> {esc(event_title)}",
        f"🗓 {fmt_datetime(service_datetime)}",
    ]
    loc = location_line(location)
    if loc:
        lines.append(loc)
    return "\n".join(lines)


def announce_setlist_published(
    *,
    event_title: str,
    service_datetime: datetime,
    song_titles: list[str] | None = None,
) -> str:
    """Объявление команде: опубликован сет-лист."""
    lines = [
        f"📋 <b>Сет-лист готов</b> — {esc(event_title)}",
        f"🗓 {fmt_datetime(service_datetime)}",
    ]
    if song_titles:
        lines.append("")
        lines.append("Поём:")
        lines.extend(f"• {esc(title)}" for title in song_titles)
    return "\n".join(lines)


def group_day_before_message(
    *,
    event_title: str,
    service_datetime: datetime,
    is_rehearsal: bool,
    location: str | None = None,
    song_titles: list[str] | None = None,
) -> str:
    """Групповое напоминание за день до репетиции или служения."""
    if is_rehearsal:
        lines = [
            f"🥁 <b>Завтра репетиция</b> — {esc(event_title)}",
            f"🗓 {fmt_datetime(service_datetime)}",
        ]
    else:
        lines = [
            f"🎶 <b>Завтра служение</b> — {esc(event_title)}",
            f"🗓 {fmt_datetime(service_datetime)}",
        ]
    loc = location_line(location)
    if loc:
        lines.append(loc)
    if not is_rehearsal and song_titles:
        lines.append("")
        lines.append("Поём:")
        lines.extend(f"• {esc(title)}" for title in song_titles)
    return "\n".join(lines)


def group_rehearsal_2h_message(
    *,
    event_title: str,
    prep_datetime: datetime,
    is_rehearsal: bool,
    location: str | None = None,
) -> str:
    """Групповое напоминание за 2 часа до репетиции/саундчека."""
    what = "Репетиция" if is_rehearsal else "Саундчек"
    lines = [
        f"⏰ <b>{what} через 2 часа</b>",
        f"{esc(event_title)} · 🕐 {fmt_time(prep_datetime)}",
    ]
    loc = location_line(location)
    if loc:
        lines.append(loc)
    return "\n".join(lines)
