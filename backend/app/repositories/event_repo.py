"""Репозиторий событий, серий и назначений участников."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import EventType
from app.models.event import (
    Event,
    EventAssignment,
    EventAssignmentRole,
    EventRoleRequirement,
    EventSeries,
)
from app.models.membership import Membership
from app.models.team import TeamRole
from app.models.user import User


async def create_event(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    title: str,
    type_: str | None,
    service_datetime: datetime,
    soundcheck_datetime: datetime | None,
    location: str | None,
    notes: str | None,
    created_by: uuid.UUID,
    series_id: uuid.UUID | None = None,
    service_event_id: uuid.UUID | None = None,
) -> Event:
    """Создаёт событие."""
    event = Event(
        team_id=team_id,
        title=title,
        type=type_,
        service_datetime=service_datetime,
        soundcheck_datetime=soundcheck_datetime,
        location=location,
        notes=notes,
        created_by=created_by,
        series_id=series_id,
        service_event_id=service_event_id,
    )
    db.add(event)
    await db.flush()
    return event


async def create_series(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    rule: dict[str, Any],
    created_by: uuid.UUID,
) -> EventSeries:
    """Создаёт запись серии (шаблон повторений)."""
    series = EventSeries(team_id=team_id, rule=rule, created_by=created_by)
    db.add(series)
    await db.flush()
    return series


async def list_for_team(db: AsyncSession, *, team_id: uuid.UUID) -> list[Event]:
    """Возвращает события команды, отсортированные по дате служения."""
    result = await db.execute(
        select(Event).where(Event.team_id == team_id).order_by(Event.service_datetime.asc())
    )
    return list(result.scalars().all())


async def get_by_id(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
) -> Event | None:
    """Возвращает событие команды по идентификатору."""
    result = await db.execute(select(Event).where(Event.team_id == team_id, Event.id == event_id))
    return result.scalar_one_or_none()


async def get_by_id_only(db: AsyncSession, *, event_id: uuid.UUID) -> Event | None:
    """Возвращает событие по id без проверки команды (для публичных сценариев)."""
    result = await db.execute(select(Event).where(Event.id == event_id))
    return result.scalar_one_or_none()


async def list_assignments(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
) -> list[EventAssignment]:
    """Возвращает назначения события."""
    result = await db.execute(
        select(EventAssignment)
        .where(EventAssignment.event_id == event_id)
        .order_by(EventAssignment.created_at.asc())
    )
    return list(result.scalars().all())


async def list_assignment_roles(
    db: AsyncSession,
    *,
    assignment_ids: list[uuid.UUID],
) -> list[EventAssignmentRole]:
    """Возвращает функции для набора назначений."""
    if not assignment_ids:
        return []
    result = await db.execute(
        select(EventAssignmentRole).where(EventAssignmentRole.assignment_id.in_(assignment_ids))
    )
    return list(result.scalars().all())


async def list_assignments_with_members(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
) -> list[tuple[EventAssignment, Membership, User]]:
    """Возвращает назначения события вместе с участником и пользователем."""
    result = await db.execute(
        select(EventAssignment, Membership, User)
        .join(Membership, Membership.id == EventAssignment.membership_id)
        .join(User, User.id == Membership.user_id)
        .where(EventAssignment.event_id == event_id)
        .order_by(EventAssignment.created_at.asc())
    )
    return list(result.tuples().all())


async def list_assigned_membership_ids(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
) -> list[uuid.UUID]:
    """Возвращает membership_id всех назначенных на событие участников."""
    result = await db.execute(
        select(EventAssignment.membership_id).where(EventAssignment.event_id == event_id)
    )
    return list(result.scalars().all())


async def get_next_event(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    now: datetime,
) -> Event | None:
    """Возвращает ближайшее предстоящее событие команды (служение в будущем)."""
    result = await db.execute(
        select(Event)
        .where(Event.team_id == team_id, Event.service_datetime >= now)
        .order_by(Event.service_datetime.asc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def list_events_with_service_between(
    db: AsyncSession,
    *,
    start: datetime,
    end: datetime,
) -> list[Event]:
    """События, чьё служение попадает в окно [start, end]."""
    result = await db.execute(
        select(Event).where(
            Event.service_datetime >= start,
            Event.service_datetime <= end,
        )
    )
    return list(result.scalars().all())


async def list_events_with_prep_between(
    db: AsyncSession,
    *,
    start: datetime,
    end: datetime,
) -> list[Event]:
    """События, чья подготовка попадает в окно [start, end].

    Подготовка = собственное время репетиции (для события `type='rehearsal'`),
    иначе саундчек служения.
    """
    rehearsal_in = (
        (Event.type == EventType.REHEARSAL)
        & (Event.service_datetime >= start)
        & (Event.service_datetime <= end)
    )
    soundcheck_in = (Event.soundcheck_datetime >= start) & (Event.soundcheck_datetime <= end)
    result = await db.execute(select(Event).where(rehearsal_in | soundcheck_in))
    return list(result.scalars().all())


async def get_assignment(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
    membership_id: uuid.UUID,
) -> EventAssignment | None:
    """Возвращает назначение участника на событие."""
    result = await db.execute(
        select(EventAssignment).where(
            EventAssignment.event_id == event_id,
            EventAssignment.membership_id == membership_id,
        )
    )
    return result.scalar_one_or_none()


async def get_assignment_by_id(
    db: AsyncSession,
    *,
    assignment_id: uuid.UUID,
) -> EventAssignment | None:
    """Возвращает назначение по идентификатору."""
    result = await db.execute(select(EventAssignment).where(EventAssignment.id == assignment_id))
    return result.scalar_one_or_none()


async def create_assignment(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
    membership_id: uuid.UUID,
    created_by: uuid.UUID,
) -> EventAssignment:
    """Создаёт назначение участника на событие."""
    assignment = EventAssignment(
        event_id=event_id,
        membership_id=membership_id,
        created_by=created_by,
    )
    db.add(assignment)
    await db.flush()
    return assignment


async def add_assignment_role(
    db: AsyncSession,
    *,
    assignment_id: uuid.UUID,
    team_role_id: uuid.UUID,
) -> EventAssignmentRole:
    """Добавляет функцию к назначению."""
    role = EventAssignmentRole(assignment_id=assignment_id, team_role_id=team_role_id)
    db.add(role)
    await db.flush()
    return role


async def update_telegram_confirm_message(
    db: AsyncSession,
    *,
    assignment: EventAssignment,
    chat_id: str,
    message_id: int,
) -> None:
    """Сохраняет ссылку на последнее Telegram-сообщение с кнопками подтверждения."""
    assignment.telegram_confirm_chat_id = chat_id
    assignment.telegram_confirm_message_id = message_id
    await db.flush()


async def delete_assignment(db: AsyncSession, *, assignment: EventAssignment) -> None:
    """Удаляет назначение участника (функции удаляются каскадом)."""
    await db.delete(assignment)
    await db.flush()


async def delete_event(db: AsyncSession, *, event: Event) -> None:
    """Удаляет событие."""
    await db.delete(event)
    await db.flush()


async def list_required_roles(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
) -> list[EventRoleRequirement]:
    """Возвращает кастомный состав служения (оверрайд), если задан."""
    result = await db.execute(
        select(EventRoleRequirement)
        .where(EventRoleRequirement.event_id == event_id)
        .order_by(EventRoleRequirement.created_at.asc())
    )
    return list(result.scalars().all())


async def replace_required_roles(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
    rows: list[tuple[uuid.UUID, int]],
) -> list[EventRoleRequirement]:
    """Полностью заменяет кастомный состав служения. Пустой список — сброс к дефолту."""
    existing = await db.execute(
        select(EventRoleRequirement).where(EventRoleRequirement.event_id == event_id)
    )
    for row in existing.scalars().all():
        await db.delete(row)
    await db.flush()

    created: list[EventRoleRequirement] = []
    for team_role_id, required_count in rows:
        req = EventRoleRequirement(
            event_id=event_id,
            team_role_id=team_role_id,
            required_count=required_count,
        )
        db.add(req)
        created.append(req)
    await db.flush()
    return created


async def list_assignment_role_names(
    db: AsyncSession,
    *,
    assignment_ids: list[uuid.UUID],
) -> list[tuple[uuid.UUID, str]]:
    """Пары (assignment_id, название функции) для набора назначений, включая архивные функции."""
    if not assignment_ids:
        return []
    result = await db.execute(
        select(EventAssignmentRole.assignment_id, TeamRole.name)
        .join(TeamRole, TeamRole.id == EventAssignmentRole.team_role_id)
        .where(EventAssignmentRole.assignment_id.in_(assignment_ids))
    )
    return list(result.tuples().all())
