"""Немедленные задачи уведомлений: обработчики задач из Redis-очереди.

Воркер (`app.worker`) забирает задачу из очереди и передаёт в `process_task`, который
по `kind` вызывает нужный обработчик: личные сообщения о назначениях, отмене, смене
доступа; объявления в групповой чат. Периодические напоминания — `scans`.

Репозитории и `app.bot.sender` импортируются как модули и вызываются атрибутами
(`event_repo.get_by_id(...)`) — тесты подменяют их через `monkeypatch.setattr(module, ...)`.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime
from typing import Any

from aiogram import Bot
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.bot import formatters, sender
from app.bot.sender import SentMessage
from app.models.enums import AccessLevel, EventAssignmentStatus, NotificationKind
from app.repositories import (
    event_repo,
    membership_repo,
    notification_repo,
    setlist_repo,
    team_repo,
    user_repo,
)
from app.services.notification_service import wants_telegram

logger = logging.getLogger(__name__)


async def role_names_for_assignment(db: AsyncSession, *, assignment_id: uuid.UUID) -> list[str]:
    """Названия функций (event_role) одного назначения."""
    rows = await event_repo.list_assignment_role_names(db, assignment_ids=[assignment_id])
    return [name for _assignment_id, name in rows]


async def save_confirm_message_ref(
    db: AsyncSession,
    *,
    assignment_id: uuid.UUID,
    sent: SentMessage | None,
) -> None:
    """Запоминает Telegram-сообщение с кнопками подтверждения для последующего edit."""
    if sent is None:
        return
    assignment = await event_repo.get_assignment_by_id(db, assignment_id=assignment_id)
    if assignment is None:
        return
    await event_repo.update_telegram_confirm_message(
        db,
        assignment=assignment,
        chat_id=sent.chat_id,
        message_id=sent.message_id,
    )
    await db.flush()


async def process_task(
    task: dict[str, Any],
    *,
    db: AsyncSession,
    bot: Bot,
    redis: Redis,
) -> None:
    """Обрабатывает одну задачу из очереди по её `kind`.

    Таблица `kind` → обработчик должна совпадать с тем, что кладёт `NotificationService`.
    """
    del redis  # зарезервировано под задачи, которым нужен Redis (пока таких нет)
    kind = task.get("kind")
    if kind == NotificationKind.ASSIGNMENT_CREATED:
        await _send_assignment_created(db, bot, task)
    elif kind == NotificationKind.ASSIGNMENT_STATUS_SYNC:
        await _sync_assignment_status(db, bot, task)
    elif kind == NotificationKind.ASSIGNMENT_WITHDRAWN:
        await _send_assignment_withdrawn(db, bot, task)
    elif kind == NotificationKind.UNCONFIRMED_REMINDER:
        await _send_manual_unconfirmed(db, bot, task)
    elif kind == NotificationKind.EVENT_CANCELLED:
        await _send_event_cancelled(db, bot, task)
    elif kind == NotificationKind.ACCESS_LEVEL_CHANGED:
        await _send_access_level_changed(db, bot, task)
    elif kind == NotificationKind.OWNERSHIP_TRANSFERRED:
        await _send_ownership_transferred(db, bot, task)
    elif kind == "announce":
        await _send_announce(db, bot, task)
    else:
        logger.warning("Неизвестный тип задачи уведомления", extra={"kind": kind})


async def _send_assignment_created(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """ЛС участнику о новом назначении с кнопками подтверждения."""
    assignment = await event_repo.get_assignment_by_id(
        db, assignment_id=uuid.UUID(task["assignment_id"])
    )
    if assignment is None:
        return
    team_id = uuid.UUID(task["team_id"])
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=assignment.event_id)
    if event is None:
        return
    membership = await membership_repo.get_by_id(db, membership_id=assignment.membership_id)
    if membership is None:
        return
    identity = await user_repo.get_telegram_identity(db, user_id=membership.user_id)
    if identity is None:
        return
    team = await team_repo.get_by_id(db, team_id=team_id)
    if team is None:
        return
    text = formatters.assignment_message(
        event_title=event.title,
        team_name=team.name,
        service_datetime=event.service_datetime,
        soundcheck_datetime=event.soundcheck_datetime,
        rehearsal_datetime=event.rehearsal_datetime,
        role_names=await role_names_for_assignment(db, assignment_id=assignment.id),
        location=event.location,
    )
    sent = await sender.send_dm(
        bot,
        chat_id=identity.identifier,
        text=text,
        keyboard=formatters.confirm_keyboard(str(assignment.id)),
    )
    await save_confirm_message_ref(db, assignment_id=assignment.id, sent=sent)
    await db.commit()


async def _sync_assignment_status(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Редактирует Telegram-сообщение участника после смены статуса в приложении."""
    assignment = await event_repo.get_assignment_by_id(
        db, assignment_id=uuid.UUID(task["assignment_id"])
    )
    if assignment is None:
        return
    if (
        assignment.telegram_confirm_chat_id is None
        or assignment.telegram_confirm_message_id is None
    ):
        return
    event = await event_repo.get_by_id(
        db, team_id=uuid.UUID(task["team_id"]), event_id=assignment.event_id
    )
    if event is None:
        return
    receipt = formatters.receipt_message(
        event_title=event.title,
        service_datetime=event.service_datetime,
        status=assignment.status,
    )
    await sender.edit_dm(
        bot,
        chat_id=assignment.telegram_confirm_chat_id,
        message_id=assignment.telegram_confirm_message_id,
        text=receipt,
    )


async def _send_assignment_withdrawn(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """ЛС всем лидерам/владельцам команды: участник отозвал согласие, нужна замена."""
    assignment = await event_repo.get_assignment_by_id(
        db, assignment_id=uuid.UUID(task["assignment_id"])
    )
    if assignment is None:
        return
    team_id = uuid.UUID(task["team_id"])
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=assignment.event_id)
    if event is None:
        return
    member_row = await membership_repo.get_member_with_user(
        db, membership_id=assignment.membership_id
    )
    if member_row is None:
        return
    _membership, member_user = member_row
    text = formatters.withdrawn_message(
        member_name=member_user.display_name,
        role_names=await role_names_for_assignment(db, assignment_id=assignment.id),
        status=assignment.status,
        comment=assignment.comment,
        event_title=event.title,
        service_datetime=event.service_datetime,
    )
    for membership, user in await membership_repo.list_members(db, team_id=team_id):
        if membership.access_level not in (AccessLevel.OWNER, AccessLevel.LEADER):
            continue
        identity = await user_repo.get_telegram_identity(db, user_id=user.id)
        if identity is None:
            continue
        await sender.send_dm(
            bot,
            chat_id=identity.identifier,
            text=text,
            keyboard=formatters.open_app_keyboard(),
        )


async def _send_manual_unconfirmed(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Ручное напоминание не ответившим (по кнопке лидера) — без журнала идемпотентности."""
    team_id = uuid.UUID(task["team_id"])
    event_id = uuid.UUID(task["event_id"])
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=event_id)
    if event is None:
        return
    for assignment, _membership, user in await event_repo.list_assignments_with_members(
        db, event_id=event_id
    ):
        if assignment.status != EventAssignmentStatus.PENDING:
            continue
        identity = await user_repo.get_telegram_identity(db, user_id=user.id)
        if identity is None:
            continue
        text = formatters.unconfirmed_reminder_message(
            event_title=event.title,
            service_datetime=event.service_datetime,
            role_names=await role_names_for_assignment(db, assignment_id=assignment.id),
            location=event.location,
        )
        sent = await sender.send_dm(
            bot,
            chat_id=identity.identifier,
            text=text,
            keyboard=formatters.confirm_keyboard(str(assignment.id)),
        )
        await save_confirm_message_ref(db, assignment_id=assignment.id, sent=sent)
    await db.commit()


async def _send_event_cancelled(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Уведомляет участника об отмене служения (снимок данных лежит в самой задаче)."""
    team_id = uuid.UUID(task["team_id"])
    user_id = uuid.UUID(task["user_id"])

    if not await wants_telegram(
        db, user_id=user_id, team_id=team_id, kind=NotificationKind.EVENT_CANCELLED
    ):
        return

    identity = await user_repo.get_telegram_identity(db, user_id=user_id)
    if identity is None:
        return

    text = formatters.event_cancelled_message(
        event_title=task["event_title"],
        service_datetime=datetime.fromisoformat(task["service_datetime"]),
        role_names=list(task.get("role_names") or []),
    )
    await sender.send_dm(bot, chat_id=identity.identifier, text=text)


async def _send_access_level_changed(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Уведомляет участника о смене access_level."""
    team_id = uuid.UUID(task["team_id"])
    row = await membership_repo.get_member_with_user(
        db, membership_id=uuid.UUID(task["membership_id"])
    )
    if row is None:
        return
    _membership, user = row

    if not await wants_telegram(
        db, user_id=user.id, team_id=team_id, kind=NotificationKind.ACCESS_LEVEL_CHANGED
    ):
        return

    identity = await user_repo.get_telegram_identity(db, user_id=user.id)
    if identity is None:
        return

    team = await team_repo.get_by_id(db, team_id=team_id)
    if team is None:
        return

    text = formatters.access_level_changed_message(
        team_name=team.name,
        old_level=task["old_level"],
        new_level=task["new_level"],
    )
    await sender.send_dm(bot, chat_id=identity.identifier, text=text)


async def _send_ownership_transferred(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Уведомляет нового и бывшего владельца о передаче команды."""
    team_id = uuid.UUID(task["team_id"])
    team = await team_repo.get_by_id(db, team_id=team_id)
    if team is None:
        return

    recipients = (
        (uuid.UUID(task["new_owner_user_id"]), formatters.ownership_transferred_new_owner_message),
        (
            uuid.UUID(task["former_owner_user_id"]),
            formatters.ownership_transferred_former_owner_message,
        ),
    )
    for user_id, message_fn in recipients:
        if not await wants_telegram(
            db, user_id=user_id, team_id=team_id, kind=NotificationKind.OWNERSHIP_TRANSFERRED
        ):
            continue
        identity = await user_repo.get_telegram_identity(db, user_id=user_id)
        if identity is None:
            continue
        await sender.send_dm(bot, chat_id=identity.identifier, text=message_fn(team_name=team.name))


async def _send_announce(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Объявление в групповые чаты команды: новое служение, сет-лист или произвольный текст."""
    team_id = uuid.UUID(task["team_id"])
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=uuid.UUID(task["event_id"]))
    if event is None:
        return
    announce_kind = task.get("announce_kind")
    if announce_kind == NotificationKind.SETLIST_PUBLISHED:
        song_titles = await setlist_repo.list_song_titles(db, event_id=event.id)
        text = formatters.announce_setlist_published(
            event_title=event.title,
            service_datetime=event.service_datetime,
            song_titles=song_titles or None,
        )
    elif task.get("text"):
        text = task["text"]
    else:
        text = formatters.announce_event_created(
            event_title=event.title,
            service_datetime=event.service_datetime,
            location=event.location,
        )
    channels = await notification_repo.list_enabled_channels(
        db, team_id=team_id, type_="telegram_chat"
    )
    keyboard = formatters.group_open_keyboard()
    for channel in channels:
        await sender.send_to_channel(bot, chat_id=channel.target, text=text, keyboard=keyboard)
