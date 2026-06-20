"""Отправка сообщений через Telegram Bot API.

Изолирует сетевые вызовы aiogram. В тестах модуль мокается целиком, поэтому
бизнес-логика воркера не зависит от реального Telegram.
"""

from __future__ import annotations

import logging

from aiogram import Bot
from aiogram.exceptions import TelegramForbiddenError
from aiogram.types import InlineKeyboardMarkup

logger = logging.getLogger(__name__)


async def send_dm(
    bot: Bot,
    *,
    chat_id: str,
    text: str,
    keyboard: InlineKeyboardMarkup | None = None,
) -> bool:
    """Шлёт личное сообщение пользователю.

    chat_id для ЛС = telegram user id. Если бот не запущен пользователем
    (`/start`), Telegram вернёт 403 — это не ошибка приложения, просто пропускаем.

    Returns:
        True, если сообщение отправлено; False, если ЛС недоступно.
    """
    try:
        await bot.send_message(chat_id=chat_id, text=text, reply_markup=keyboard)
        return True
    except TelegramForbiddenError:
        logger.info("ЛС недоступно: пользователь не запускал бота", extra={"chat_id": chat_id})
        return False


async def send_to_channel(bot: Bot, *, chat_id: str, text: str) -> bool:
    """Шлёт объявление в групповой чат команды."""
    try:
        await bot.send_message(chat_id=chat_id, text=text)
        return True
    except TelegramForbiddenError:
        logger.warning("Нет доступа к чату канала", extra={"chat_id": chat_id})
        return False
