"""Отправка сообщений через Telegram Bot API.

Изолирует сетевые вызовы aiogram. В тестах модуль мокается целиком, поэтому
бизнес-логика воркера не зависит от реального Telegram.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

from aiogram import Bot
from aiogram.exceptions import TelegramBadRequest, TelegramForbiddenError
from aiogram.types import InlineKeyboardMarkup

logger = logging.getLogger(__name__)

_PARSE_MODE = "HTML"


@dataclass(frozen=True, slots=True)
class SentMessage:
    """Результат успешной отправки личного сообщения."""

    chat_id: str
    message_id: int


async def send_dm(
    bot: Bot,
    *,
    chat_id: str,
    text: str,
    keyboard: InlineKeyboardMarkup | None = None,
) -> SentMessage | None:
    """Шлёт личное сообщение пользователю.

    chat_id для ЛС = telegram user id. Если бот не запущен пользователем
    (`/start`), Telegram вернёт 403 — это не ошибка приложения, просто пропускаем.

    Returns:
        SentMessage при успехе; None, если ЛС недоступно.
    """
    try:
        message = await bot.send_message(
            chat_id=chat_id,
            text=text,
            reply_markup=keyboard,
            parse_mode=_PARSE_MODE,
        )
        return SentMessage(chat_id=str(chat_id), message_id=message.message_id)
    except TelegramForbiddenError:
        logger.info("ЛС недоступно: пользователь не запускал бота", extra={"chat_id": chat_id})
        return None
    except TelegramBadRequest as exc:
        logger.warning(
            "Не удалось отправить личное Telegram-сообщение",
            extra={"chat_id": chat_id, "error": str(exc)},
        )
        return None


async def edit_dm(
    bot: Bot,
    *,
    chat_id: str,
    message_id: int,
    text: str,
    keyboard: InlineKeyboardMarkup | None = None,
) -> bool:
    """Редактирует ранее отправленное личное сообщение.

    Returns:
        True при успехе; False, если сообщение недоступно или уже изменено.
    """
    try:
        await bot.edit_message_text(
            chat_id=chat_id,
            message_id=message_id,
            text=text,
            reply_markup=keyboard,
            parse_mode=_PARSE_MODE,
        )
        return True
    except TelegramBadRequest as exc:
        logger.warning(
            "Не удалось отредактировать Telegram-сообщение",
            extra={"chat_id": chat_id, "message_id": message_id, "error": str(exc)},
        )
        return False
    except TelegramForbiddenError:
        logger.info(
            "ЛС недоступно при редактировании сообщения",
            extra={"chat_id": chat_id, "message_id": message_id},
        )
        return False


async def send_to_channel(
    bot: Bot,
    *,
    chat_id: str,
    text: str,
    keyboard: InlineKeyboardMarkup | None = None,
) -> bool:
    """Шлёт объявление в групповой чат команды."""
    try:
        await bot.send_message(
            chat_id=chat_id,
            text=text,
            reply_markup=keyboard,
            parse_mode=_PARSE_MODE,
        )
        return True
    except TelegramForbiddenError:
        logger.warning("Нет доступа к чату канала", extra={"chat_id": chat_id})
        return False
    except TelegramBadRequest as exc:
        logger.warning(
            "Не удалось отправить сообщение в групповой чат",
            extra={"chat_id": chat_id, "error": str(exc)},
        )
        return False
