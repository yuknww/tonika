"""Репозиторий уведомлений: каналы команды, личные настройки, журнал отправок."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import (
    NotificationChannel,
    NotificationLog,
    NotificationPreference,
)

# ---------------------------------------------------------------------------
# Каналы команды
# ---------------------------------------------------------------------------


async def create_channel(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    type_: str,
    target: str,
) -> NotificationChannel:
    """Создаёт канал команды (групповой чат и т.п.)."""
    channel = NotificationChannel(team_id=team_id, type=type_, target=target)
    db.add(channel)
    await db.flush()
    return channel


async def get_channel_by_target(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    type_: str,
    target: str,
) -> NotificationChannel | None:
    """Возвращает канал команды по типу и адресу (уникального индекса на них нет)."""
    result = await db.execute(
        select(NotificationChannel).where(
            NotificationChannel.team_id == team_id,
            NotificationChannel.type == type_,
            NotificationChannel.target == target,
        )
    )
    return result.scalars().first()


async def list_channels(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
) -> list[NotificationChannel]:
    """Возвращает каналы команды."""
    result = await db.execute(
        select(NotificationChannel)
        .where(NotificationChannel.team_id == team_id)
        .order_by(NotificationChannel.created_at.asc())
    )
    return list(result.scalars().all())


async def list_enabled_channels(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    type_: str | None = None,
) -> list[NotificationChannel]:
    """Возвращает включённые каналы команды (опц. фильтр по типу)."""
    stmt = select(NotificationChannel).where(
        NotificationChannel.team_id == team_id,
        NotificationChannel.is_enabled.is_(True),
    )
    if type_ is not None:
        stmt = stmt.where(NotificationChannel.type == type_)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_channel(
    db: AsyncSession,
    *,
    channel_id: uuid.UUID,
) -> NotificationChannel | None:
    """Возвращает канал по идентификатору."""
    result = await db.execute(
        select(NotificationChannel).where(NotificationChannel.id == channel_id)
    )
    return result.scalar_one_or_none()


async def delete_channel(db: AsyncSession, *, channel: NotificationChannel) -> None:
    """Удаляет канал команды."""
    await db.delete(channel)
    await db.flush()


# ---------------------------------------------------------------------------
# Личные настройки уведомлений
# ---------------------------------------------------------------------------


async def list_preferences(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
) -> list[NotificationPreference]:
    """Возвращает все настройки уведомлений пользователя."""
    result = await db.execute(
        select(NotificationPreference).where(NotificationPreference.user_id == user_id)
    )
    return list(result.scalars().all())


async def get_preference(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    team_id: uuid.UUID | None,
    kind: str,
) -> NotificationPreference | None:
    """Возвращает конкретную настройку (user + team + kind)."""
    stmt = select(NotificationPreference).where(
        NotificationPreference.user_id == user_id,
        NotificationPreference.kind == kind,
    )
    if team_id is None:
        stmt = stmt.where(NotificationPreference.team_id.is_(None))
    else:
        stmt = stmt.where(NotificationPreference.team_id == team_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def upsert_preference(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    team_id: uuid.UUID | None,
    kind: str,
    via_email: bool,
    via_telegram: bool,
) -> NotificationPreference:
    """Создаёт или обновляет настройку уведомления."""
    pref = await get_preference(db, user_id=user_id, team_id=team_id, kind=kind)
    if pref is None:
        pref = NotificationPreference(
            user_id=user_id,
            team_id=team_id,
            kind=kind,
            via_email=via_email,
            via_telegram=via_telegram,
        )
        db.add(pref)
    else:
        pref.via_email = via_email
        pref.via_telegram = via_telegram
    await db.flush()
    return pref


# ---------------------------------------------------------------------------
# Журнал отправок (идемпотентность напоминаний)
# ---------------------------------------------------------------------------


async def log_exists(
    db: AsyncSession,
    *,
    kind: str,
    event_id: uuid.UUID | None,
    target_user_id: uuid.UUID | None,
) -> bool:
    """Возвращает True, если такое уведомление уже отправлялось."""
    stmt = select(NotificationLog.id).where(NotificationLog.kind == kind)
    if event_id is None:
        stmt = stmt.where(NotificationLog.event_id.is_(None))
    else:
        stmt = stmt.where(NotificationLog.event_id == event_id)
    if target_user_id is None:
        stmt = stmt.where(NotificationLog.target_user_id.is_(None))
    else:
        stmt = stmt.where(NotificationLog.target_user_id == target_user_id)
    result = await db.execute(stmt)
    return result.first() is not None


async def record_log(
    db: AsyncSession,
    *,
    kind: str,
    event_id: uuid.UUID | None,
    target_user_id: uuid.UUID | None,
) -> NotificationLog:
    """Записывает факт отправки уведомления (для идемпотентности)."""
    entry = NotificationLog(kind=kind, event_id=event_id, target_user_id=target_user_id)
    db.add(entry)
    await db.flush()
    return entry
