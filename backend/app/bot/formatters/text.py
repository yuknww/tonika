"""Текстовые примитивы сообщений бота: экранирование HTML, даты и время по-русски, строки-фрагменты.

Часовой пояс отображения — Europe/Moscow, как на фронте (`dates.ts`).
"""

from __future__ import annotations

import html
from datetime import datetime
from zoneinfo import ZoneInfo

_DISPLAY_TZ = ZoneInfo("Europe/Moscow")

# Короткие месяцы для человекочитаемых дат.
_MONTHS_RU = [
    "янв",
    "фев",
    "мар",
    "апр",
    "май",
    "июн",
    "июл",
    "авг",
    "сен",
    "окт",
    "ноя",
    "дек",
]


def esc(value: str) -> str:
    """Экранирует пользовательский текст для Telegram HTML."""
    return html.escape(value, quote=False)


def to_display_tz(dt: datetime) -> datetime:
    """Переводит aware/naive datetime в Europe/Moscow для UI."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=ZoneInfo("UTC")).astimezone(_DISPLAY_TZ)
    return dt.astimezone(_DISPLAY_TZ)


def fmt_datetime(dt: datetime) -> str:
    """Человекочитаемая дата-время: «18 янв, 11:00» (Europe/Moscow)."""
    local = to_display_tz(dt)
    return f"{local.day} {_MONTHS_RU[local.month - 1]}, {local.hour:02d}:{local.minute:02d}"


def fmt_time(dt: datetime) -> str:
    """Только время: «9:40» (Europe/Moscow)."""
    local = to_display_tz(dt)
    return f"{local.hour}:{local.minute:02d}"


def roles_line(role_names: list[str]) -> str:
    """Список функций через запятую или «—», если функций нет."""
    return ", ".join(esc(name) for name in role_names) if role_names else "—"


def location_line(location: str | None) -> str | None:
    """Строка с местом («📍 …») или `None`, если место не указано."""
    if not location:
        return None
    return f"📍 {esc(location)}"
