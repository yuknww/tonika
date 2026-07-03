"""Обработка задач уведомлений и периодическое сканирование напоминаний.

Логика отделена от long-polling бота, чтобы её можно было тестировать,
подменяя `app.bot.sender` (без сети). Воркер (`app.worker`) вызывает эти функции.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from aiogram import Bot
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.bot import formatters, sender
from app.bot.sender import SentMessage
from app.core.config import get_settings
from app.models.enums import (
    AccessLevel,
    EventAssignmentStatus,
    EventType,
    NotificationKind,
)
from app.models.event import Event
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

# Особый kind журнала для отметки last_served_at (вне NotificationKind).
_LAST_SERVED_LOG = "last_served"


async def _role_names_for_assignment(
    db: AsyncSession, *, team_id: uuid.UUID, assignment_id: uuid.UUID
) -> list[str]:
    """Имена функций конкретного назначения."""
    roles = await event_repo.list_assignment_roles(db, assignment_ids=[assignment_id])
    team_roles = await team_repo.list_roles(db, team_id=team_id, include_archived=True)
    name_by_id = {r.id: r.name for r in team_roles}
    return [name_by_id.get(r.team_role_id, "—") for r in roles]


# ---------------------------------------------------------------------------
# Немедленные задачи (из очереди)
# ---------------------------------------------------------------------------


async def _save_confirm_message_ref(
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
    """Обрабатывает одну задачу из очереди по её `kind`."""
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
    role_names = await _role_names_for_assignment(
        db, team_id=event.team_id, assignment_id=assignment.id
    )
    text = formatters.assignment_message(
        event_title=event.title,
        team_name=team.name,
        service_datetime=event.service_datetime,
        soundcheck_datetime=event.soundcheck_datetime,
        rehearsal_datetime=event.rehearsal_datetime,
        role_names=role_names,
        location=event.location,
    )
    sent = await sender.send_dm(
        bot,
        chat_id=identity.identifier,
        text=text,
        keyboard=formatters.confirm_keyboard(str(assignment.id)),
    )
    await _save_confirm_message_ref(db, assignment_id=assignment.id, sent=sent)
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
    role_names = await _role_names_for_assignment(db, team_id=team_id, assignment_id=assignment.id)
    text = formatters.withdrawn_message(
        member_name=member_user.display_name,
        role_names=role_names,
        status=assignment.status,
        comment=assignment.comment,
        event_title=event.title,
        service_datetime=event.service_datetime,
    )
    # Шлём всем лидерам/владельцам команды, у кого есть Telegram.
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
    """Ручное напоминание не ответившим (по кнопке лидера) — без журнала."""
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
        role_names = await _role_names_for_assignment(
            db, team_id=team_id, assignment_id=assignment.id
        )
        text = formatters.unconfirmed_reminder_message(
            event_title=event.title,
            service_datetime=event.service_datetime,
            role_names=role_names,
            location=event.location,
        )
        sent = await sender.send_dm(
            bot,
            chat_id=identity.identifier,
            text=text,
            keyboard=formatters.confirm_keyboard(str(assignment.id)),
        )
        await _save_confirm_message_ref(db, assignment_id=assignment.id, sent=sent)
    await db.commit()


async def _send_event_cancelled(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Уведомляет участника об отмене служения (snapshot из задачи)."""
    team_id = uuid.UUID(task["team_id"])
    user_id = uuid.UUID(task["user_id"])
    service_dt = datetime.fromisoformat(task["service_datetime"])
    role_names = list(task.get("role_names") or [])

    if not await wants_telegram(
        db,
        user_id=user_id,
        team_id=team_id,
        kind=NotificationKind.EVENT_CANCELLED,
    ):
        return

    identity = await user_repo.get_telegram_identity(db, user_id=user_id)
    if identity is None:
        return

    text = formatters.event_cancelled_message(
        event_title=task["event_title"],
        service_datetime=service_dt,
        role_names=role_names,
    )
    await sender.send_dm(bot, chat_id=identity.identifier, text=text)


async def _send_access_level_changed(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
    """Уведомляет участника о смене access_level."""
    team_id = uuid.UUID(task["team_id"])
    membership_id = uuid.UUID(task["membership_id"])
    row = await membership_repo.get_member_with_user(db, membership_id=membership_id)
    if row is None:
        return
    _membership, user = row

    if not await wants_telegram(
        db,
        user_id=user.id,
        team_id=team_id,
        kind=NotificationKind.ACCESS_LEVEL_CHANGED,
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
    new_owner_id = uuid.UUID(task["new_owner_user_id"])
    former_owner_id = uuid.UUID(task["former_owner_user_id"])

    team = await team_repo.get_by_id(db, team_id=team_id)
    if team is None:
        return

    for user_id, message_fn in (
        (new_owner_id, formatters.ownership_transferred_new_owner_message),
        (former_owner_id, formatters.ownership_transferred_former_owner_message),
    ):
        if not await wants_telegram(
            db,
            user_id=user_id,
            team_id=team_id,
            kind=NotificationKind.OWNERSHIP_TRANSFERRED,
        ):
            continue
        identity = await user_repo.get_telegram_identity(db, user_id=user_id)
        if identity is None:
            continue
        text = message_fn(team_name=team.name)
        await sender.send_dm(bot, chat_id=identity.identifier, text=text)


async def _send_announce(db: AsyncSession, bot: Bot, task: dict[str, Any]) -> None:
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


# ---------------------------------------------------------------------------
# Периодические напоминания (планировщик)
# ---------------------------------------------------------------------------


async def _remind_assigned(
    db: AsyncSession,
    bot: Bot,
    *,
    event: Event,
    kind: NotificationKind,
    only_pending: bool,
    text_for: Any,
) -> None:
    """Общий проход по назначениям события с журналом идемпотентности."""
    for assignment, _membership, user in await event_repo.list_assignments_with_members(
        db, event_id=event.id
    ):
        if only_pending and assignment.status != EventAssignmentStatus.PENDING:
            continue
        if await notification_repo.log_exists(
            db, kind=kind, event_id=event.id, target_user_id=user.id
        ):
            continue
        if not await wants_telegram(db, user_id=user.id, team_id=event.team_id, kind=kind):
            continue
        identity = await user_repo.get_telegram_identity(db, user_id=user.id)
        if identity is None:
            continue
        role_names = await _role_names_for_assignment(
            db, team_id=event.team_id, assignment_id=assignment.id
        )
        text, keyboard = text_for(event, role_names, assignment)
        sent = await sender.send_dm(bot, chat_id=identity.identifier, text=text, keyboard=keyboard)
        if kind == NotificationKind.UNCONFIRMED_REMINDER:
            await _save_confirm_message_ref(db, assignment_id=assignment.id, sent=sent)
        await notification_repo.record_log(db, kind=kind, event_id=event.id, target_user_id=user.id)
    await db.commit()


async def _announce_group_reminder(
    db: AsyncSession,
    bot: Bot,
    *,
    event: Event,
    kind: NotificationKind,
    text: str,
) -> None:
    """Одно групповое напоминание на событие (идемпотентность через notification_log)."""
    if await notification_repo.log_exists(db, kind=kind, event_id=event.id, target_user_id=None):
        return
    channels = await notification_repo.list_enabled_channels(
        db, team_id=event.team_id, type_="telegram_chat"
    )
    if not channels:
        return
    keyboard = formatters.group_open_keyboard()
    sent_any = False
    for channel in channels:
        if await sender.send_to_channel(bot, chat_id=channel.target, text=text, keyboard=keyboard):
            sent_any = True
    if not sent_any:
        return
    await notification_repo.record_log(db, kind=kind, event_id=event.id, target_user_id=None)
    await db.commit()


async def scan_day_before(db: AsyncSession, bot: Bot, *, now: datetime) -> None:
    """Напоминание за день: служение в ближайшие 24 часа."""
    events = await event_repo.list_events_with_service_between(
        db, start=now, end=now + timedelta(hours=24)
    )
    for event in events:
        is_rehearsal = event.type == EventType.REHEARSAL
        song_titles: list[str] | None = None
        if not is_rehearsal:
            titles = await setlist_repo.list_song_titles(db, event_id=event.id)
            song_titles = titles or None
        group_text = formatters.group_day_before_message(
            event_title=event.title,
            service_datetime=event.service_datetime,
            is_rehearsal=is_rehearsal,
            location=event.location,
            song_titles=song_titles,
        )
        await _announce_group_reminder(
            db,
            bot,
            event=event,
            kind=NotificationKind.GROUP_DAY_BEFORE,
            text=group_text,
        )
        await _remind_assigned(
            db,
            bot,
            event=event,
            kind=NotificationKind.DAY_BEFORE,
            only_pending=False,
            text_for=lambda e, roles, _a: (
                formatters.day_before_message(
                    event_title=e.title,
                    service_datetime=e.service_datetime,
                    role_names=roles,
                    location=e.location,
                ),
                formatters.open_app_keyboard(),
            ),
        )


async def scan_rehearsal_2h(db: AsyncSession, bot: Bot, *, now: datetime) -> None:
    """Напоминание за 2 часа до репетиции (или саундчека служения, если репетиции нет).

    Репетиция — отдельное событие (`type='rehearsal'`) со своим `service_datetime`;
    напоминание считается от него. Для служения — от `soundcheck_datetime`.
    """
    events = await event_repo.list_events_with_prep_between(
        db, start=now, end=now + timedelta(hours=2)
    )
    for event in events:
        is_rehearsal = event.type == EventType.REHEARSAL
        prep_dt = event.service_datetime if is_rehearsal else event.soundcheck_datetime
        if prep_dt is None:
            continue
        group_text = formatters.group_rehearsal_2h_message(
            event_title=event.title,
            prep_datetime=prep_dt,
            is_rehearsal=is_rehearsal,
            location=event.location,
        )
        await _announce_group_reminder(
            db,
            bot,
            event=event,
            kind=NotificationKind.GROUP_REHEARSAL_2H,
            text=group_text,
        )
        await _remind_assigned(
            db,
            bot,
            event=event,
            kind=NotificationKind.REHEARSAL_2H,
            only_pending=False,
            text_for=lambda e, _roles, _a, _p=prep_dt, _r=is_rehearsal: (
                formatters.rehearsal_2h_message(
                    event_title=e.title,
                    prep_datetime=_p,
                    is_rehearsal=_r,
                    location=e.location,
                ),
                formatters.open_app_keyboard(),
            ),
        )


async def scan_unconfirmed(db: AsyncSession, bot: Bot, *, now: datetime) -> None:
    """Напоминание не ответившим в пределах порога до служения."""
    hours = get_settings().reminder_unconfirmed_hours
    events = await event_repo.list_events_with_service_between(
        db, start=now, end=now + timedelta(hours=hours)
    )
    for event in events:
        await _remind_assigned(
            db,
            bot,
            event=event,
            kind=NotificationKind.UNCONFIRMED_REMINDER,
            only_pending=True,
            text_for=lambda e, roles, a: (
                formatters.unconfirmed_reminder_message(
                    event_title=e.title,
                    service_datetime=e.service_datetime,
                    role_names=roles,
                    location=e.location,
                ),
                formatters.confirm_keyboard(str(a.id)),
            ),
        )


async def scan_review_materials(db: AsyncSession, bot: Bot, *, now: datetime) -> None:
    """Напоминание посмотреть разборы в пределах порога до служения."""
    hours = get_settings().reminder_review_hours
    events = await event_repo.list_events_with_service_between(
        db, start=now, end=now + timedelta(hours=hours)
    )
    for event in events:
        await _remind_assigned(
            db,
            bot,
            event=event,
            kind=NotificationKind.REVIEW_MATERIALS,
            only_pending=False,
            text_for=lambda e, _roles, _a: (
                formatters.review_materials_message(
                    event_title=e.title, service_datetime=e.service_datetime
                ),
                formatters.open_app_keyboard(),
            ),
        )


async def scan_last_served(db: AsyncSession, *, now: datetime) -> None:
    """Проставляет last_served_at подтверждённым участникам после служения."""
    events = await event_repo.list_events_with_service_between(
        db, start=now - timedelta(days=2), end=now
    )
    for event in events:
        rows = await event_repo.list_assignments_with_members(db, event_id=event.id)
        for assignment, membership, user in rows:
            if assignment.status != EventAssignmentStatus.CONFIRMED:
                continue
            if await notification_repo.log_exists(
                db, kind=_LAST_SERVED_LOG, event_id=event.id, target_user_id=user.id
            ):
                continue
            if (
                membership.last_served_at is None
                or membership.last_served_at < event.service_datetime
            ):
                membership.last_served_at = event.service_datetime
            await notification_repo.record_log(
                db, kind=_LAST_SERVED_LOG, event_id=event.id, target_user_id=user.id
            )
        await db.commit()


async def run_all_scans(session_factory: async_sessionmaker[AsyncSession], bot: Bot) -> None:
    """Один проход всех периодических задач (вызывается планировщиком)."""
    now = datetime.now(UTC)
    async with session_factory() as db:
        await scan_day_before(db, bot, now=now)
        await scan_rehearsal_2h(db, bot, now=now)
        await scan_unconfirmed(db, bot, now=now)
        await scan_review_materials(db, bot, now=now)
        await scan_last_served(db, now=now)
