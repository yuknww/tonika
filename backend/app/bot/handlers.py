"""Обработчики апдейтов бота: подтверждение участия, /start, привязка чата.

Зависимости (фабрика сессий БД, Redis) приходят через workflow-данные
диспетчера aiogram и передаются в хэндлеры как именованные аргументы.
"""

from __future__ import annotations

import logging
import uuid

from aiogram import Router
from aiogram.filters import Command, CommandObject
from aiogram.types import CallbackQuery, Message
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.bot import formatters
from app.realtime.assignment_events import publish_assignment_status_changed
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, membership_repo, user_repo
from app.services.assignment_service import apply_status_change
from app.services.notification_service import NotificationService
from app.services.notification_settings_service import NotificationSettingsService

logger = logging.getLogger(__name__)

router = Router()


@router.callback_query(lambda c: c.data and c.data.startswith("a:"))
async def on_confirm(
    callback: CallbackQuery,
    session_factory: async_sessionmaker[AsyncSession],
    redis: Redis,
) -> None:
    """Подтверждение участия по inline-кнопке: `a:<assignment_id>:<status>`."""
    data = callback.data or ""
    try:
        _, raw_id, status = data.split(":", 2)
        assignment_id = uuid.UUID(raw_id)
    except (ValueError, AttributeError):
        await callback.answer("Не получилось обработать нажатие, попробуй ещё раз")
        return

    async with session_factory() as db:
        assignment = await event_repo.get_assignment_by_id(db, assignment_id=assignment_id)
        if assignment is None:
            await callback.answer("Назначение не найдено")
            return

        # team_id из callback неизвестен — берём событие по id напрямую.
        event = await event_repo.get_by_id_only(db, event_id=assignment.event_id)
        if event is None:
            await callback.answer("Событие не найдено")
            return

        # Проверяем, что кнопку нажал владелец назначения.
        membership = await membership_repo.get_by_id(db, membership_id=assignment.membership_id)
        if membership is None:
            await callback.answer("Участник не найден")
            return
        identity = await user_repo.get_telegram_identity(db, user_id=membership.user_id)
        if identity is None or identity.identifier != str(callback.from_user.id):
            await callback.answer("Это назначение не для тебя")
            return

        withdrawn = apply_status_change(assignment, new_status=status, comment=None)
        await db.commit()

        if withdrawn:
            notifier = NotificationService(redis)
            await notifier.assignment_withdrawn(
                team_id=event.team_id,
                event_id=event.id,
                assignment_id=assignment.id,
            )

        publisher = RealtimePublisher(redis)
        await publish_assignment_status_changed(
            db,
            publisher,
            team_id=event.team_id,
            event_id=event.id,
            assignment_id=assignment.id,
            withdrawn=withdrawn,
            actor_user_id=membership.user_id,
        )

        receipt = formatters.receipt_message(
            event_title=event.title,
            service_datetime=event.service_datetime,
            status=status,
        )

    if isinstance(callback.message, Message):
        await callback.message.edit_text(receipt, parse_mode="HTML")
    await callback.answer("Готово")


@router.message(Command("start"))
async def on_start(message: Message, session_factory: async_sessionmaker[AsyncSession]) -> None:
    """Помечает, что пользователь запустил бота (теперь ему можно писать в ЛС)."""
    if message.from_user is None:
        return
    async with session_factory() as db:
        identity = await user_repo.set_bot_started(db, identifier=str(message.from_user.id))
        await db.commit()
    keyboard = formatters.open_app_only_keyboard()
    if identity is None:
        await message.answer(
            formatters.start_message_unregistered(),
            reply_markup=keyboard,
            parse_mode="HTML",
        )
    else:
        await message.answer(
            formatters.start_message_registered(),
            reply_markup=keyboard,
            parse_mode="HTML",
        )


@router.message(Command("link"))
async def on_link(
    message: Message,
    command: CommandObject,
    session_factory: async_sessionmaker[AsyncSession],
    redis: Redis,
) -> None:
    """Привязывает групповой чат к команде по коду: `/link <код>`."""
    code = (command.args or "").strip()
    if not code:
        await message.answer(
            "Чтобы привязать этот чат к команде, получи код в приложении "
            "(Команда → Уведомления) и отправь сюда: /link <код>."
        )
        return

    async with session_factory() as db:
        channel = await NotificationSettingsService(db, redis).link_telegram_chat(
            code=code, chat_id=str(message.chat.id)
        )
    if channel is None:
        await message.answer(
            "Этот код уже не действует. Получи новый в приложении "
            "(Команда → Уведомления) и повтори /link <код>."
        )
        return
    await message.answer(
        "✅ Чат привязан к команде! Сюда будут приходить объявления "
        "о служениях, репетициях и сет-листах."
    )
