"""Inline-клавиатуры бота: открыть приложение, подтвердить участие, ссылка для групп.

Mini App доступен только по HTTPS и только в личке; в группах — обычная ссылка на сайт.
"""

from __future__ import annotations

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo

from app.core.config import get_settings
from app.models.enums import EventAssignmentStatus

# Подписи кнопок ответа на назначение.
_STATUS_BUTTON = {
    EventAssignmentStatus.CONFIRMED: "Буду ✅",
    EventAssignmentStatus.DECLINED: "Не могу ❌",
    EventAssignmentStatus.MAYBE: "Под вопросом 🤔",
}


def _public_app_url() -> str:
    return get_settings().public_app_url.rstrip("/")


def _web_app_available() -> bool:
    return _public_app_url().startswith("https://")


def open_site_button() -> InlineKeyboardButton:
    """Кнопка «Открыть» для групповых сообщений — обычная ссылка."""
    return InlineKeyboardButton(text="🌐 Открыть Tonika", url=_public_app_url())


def open_app_keyboard() -> InlineKeyboardMarkup | None:
    """Кнопка «Открыть Tonika» — Mini App (только личка, только HTTPS)."""
    if not _web_app_available():
        return None
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="📲 Открыть Tonika",
                    web_app=WebAppInfo(url=_public_app_url()),
                )
            ]
        ]
    )


def open_app_only_keyboard() -> InlineKeyboardMarkup | None:
    """Алиас для /start — только кнопка открытия приложения."""
    return open_app_keyboard()


def confirm_keyboard(assignment_id: str) -> InlineKeyboardMarkup:
    """Ряд inline-кнопок подтверждения участия + «Открыть»."""
    buttons = [
        InlineKeyboardButton(
            text=_STATUS_BUTTON[status],
            callback_data=f"a:{assignment_id}:{status.value}",
        )
        for status in (
            EventAssignmentStatus.CONFIRMED,
            EventAssignmentStatus.DECLINED,
            EventAssignmentStatus.MAYBE,
        )
    ]
    rows: list[list[InlineKeyboardButton]] = [buttons]
    open_row = open_app_keyboard()
    if open_row is not None:
        rows.extend(open_row.inline_keyboard)
    return InlineKeyboardMarkup(inline_keyboard=rows)


def group_open_keyboard() -> InlineKeyboardMarkup:
    """Клавиатура для групповых объявлений — ссылка на сайт."""
    return InlineKeyboardMarkup(inline_keyboard=[[open_site_button()]])
