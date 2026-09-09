"""Чистые функции форматирования сообщений и клавиатур бота.

Без сетевых вызовов и БД — только сборка текста/кнопок. Пакет потребляется как плоский
API (`formatters.assignment_message(...)`), поэтому `__init__` — фасад: содержимое живёт
в `text` (примитивы), `keyboards`, `dm` (личные сообщения), `group` (групповой чат),
`account` (доступ, владение, /start).
"""

from app.bot.formatters.account import (
    access_level_changed_message,
    ownership_transferred_former_owner_message,
    ownership_transferred_new_owner_message,
    start_message_registered,
    start_message_unregistered,
)
from app.bot.formatters.dm import (
    assignment_message,
    day_before_message,
    event_cancelled_message,
    receipt_message,
    rehearsal_2h_message,
    review_materials_message,
    unconfirmed_reminder_message,
    withdrawn_message,
)
from app.bot.formatters.group import (
    announce_event_created,
    announce_setlist_published,
    group_day_before_message,
    group_rehearsal_2h_message,
)
from app.bot.formatters.keyboards import (
    confirm_keyboard,
    group_open_keyboard,
    open_app_keyboard,
    open_app_only_keyboard,
    open_site_button,
)
from app.bot.formatters.text import esc, fmt_datetime, fmt_time, location_line, roles_line

__all__ = [
    "access_level_changed_message",
    "announce_event_created",
    "announce_setlist_published",
    "assignment_message",
    "confirm_keyboard",
    "day_before_message",
    "esc",
    "event_cancelled_message",
    "fmt_datetime",
    "fmt_time",
    "group_day_before_message",
    "group_open_keyboard",
    "group_rehearsal_2h_message",
    "location_line",
    "open_app_keyboard",
    "open_app_only_keyboard",
    "open_site_button",
    "ownership_transferred_former_owner_message",
    "ownership_transferred_new_owner_message",
    "receipt_message",
    "rehearsal_2h_message",
    "review_materials_message",
    "roles_line",
    "start_message_registered",
    "start_message_unregistered",
    "unconfirmed_reminder_message",
    "withdrawn_message",
]
