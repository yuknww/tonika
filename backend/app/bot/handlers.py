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
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.bot import formatters
from app.models.enums import NotificationChannelType
from app.models.event import Event
from app.realtime.dispatch import publish_assignment_status_changed
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, membership_repo, notification_repo, user_repo
from app.services.event_service import apply_status_change
from app.services.notification_service import NotificationService

logger = logging.getLogger(__name__)

router = Router()

# Префикс ключа Redis для одноразовых кодов привязки группового чата.
LINK_CODE_PREFIX = "linkcode:"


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
        event = await _get_event_any(db, event_id=assignment.event_id)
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


async def _get_event_any(db: AsyncSession, *, event_id: uuid.UUID) -> Event | None:
    """Возвращает событие по id без привязки к команде (для callback бота)."""
    result = await db.execute(select(Event).where(Event.id == event_id))
    return result.scalar_one_or_none()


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

    team_id_raw = await redis.get(f"{LINK_CODE_PREFIX}{code}")
    if team_id_raw is None:
        await message.answer(
            "Этот код уже не действует. Получи новый в приложении "
            "(Команда → Уведомления) и повтори /link <код>."
        )
        return

    async with session_factory() as db:
        await notification_repo.create_channel(
            db,
            team_id=uuid.UUID(str(team_id_raw)),
            type_=NotificationChannelType.TELEGRAM_CHAT,
            target=str(message.chat.id),
        )
        await db.commit()
    await redis.delete(f"{LINK_CODE_PREFIX}{code}")
    await message.answer(
        "✅ Чат привязан к команде! Сюда будут приходить объявления "
        "о служениях, репетициях и сет-листах."
    )
