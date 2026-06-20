"""Репозиторий личного кросс-командного экрана (`/me/home`).

Запросы агрегируют данные пользователя сразу по всем его активным членствам,
поэтому вынесены отдельно от командно-ориентированного `event_repo`.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import cast

from sqlalchemy import Row, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.event import Event, EventAssignment, EventAssignmentRole
from app.models.material import SongMaterial
from app.models.membership import Membership, MembershipRole
from app.models.setlist import Setlist, SetlistItem
from app.models.song import Song
from app.models.team import Team, TeamRole


async def list_active_memberships_with_team(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
) -> list[tuple[Membership, Team]]:
    """Возвращает активные членства пользователя вместе с их командами."""
    result = await db.execute(
        select(Membership, Team)
        .join(Team, Team.id == Membership.team_id)
        .where(
            Membership.user_id == user_id,
            Membership.is_active.is_(True),
        )
        .order_by(Team.name.asc())
    )
    return list(result.tuples().all())


async def list_role_ids_for_user(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
) -> list[uuid.UUID]:
    """Возвращает все team_role_id функций пользователя во всех активных командах."""
    result = await db.execute(
        select(MembershipRole.team_role_id)
        .join(Membership, Membership.id == MembershipRole.membership_id)
        .where(
            Membership.user_id == user_id,
            Membership.is_active.is_(True),
        )
    )
    return list(result.scalars().all())


async def list_upcoming_assignments(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    now: datetime,
    until: datetime | None = None,
) -> list[tuple[EventAssignment, Event, Team]]:
    """Назначения пользователя на предстоящие события всех команд.

    Возвращает (назначение, событие, команда), отсортированные по времени служения.
    При `until` ограничивает окно сверху (для «моей недели»).
    """
    stmt = (
        select(EventAssignment, Event, Team)
        .join(Membership, Membership.id == EventAssignment.membership_id)
        .join(Event, Event.id == EventAssignment.event_id)
        .join(Team, Team.id == Event.team_id)
        .where(
            Membership.user_id == user_id,
            Membership.is_active.is_(True),
            Event.service_datetime >= now,
        )
        .order_by(Event.service_datetime.asc())
    )
    if until is not None:
        stmt = stmt.where(Event.service_datetime <= until)
    result = await db.execute(stmt)
    return list(result.tuples().all())


async def list_assignment_role_names(
    db: AsyncSession,
    *,
    assignment_ids: list[uuid.UUID],
) -> list[Row[tuple[uuid.UUID, str]]]:
    """Возвращает (assignment_id, role_name) функций для набора назначений."""
    if not assignment_ids:
        return []
    result = await db.execute(
        select(EventAssignmentRole.assignment_id, TeamRole.name)
        .join(TeamRole, TeamRole.id == EventAssignmentRole.team_role_id)
        .where(EventAssignmentRole.assignment_id.in_(assignment_ids))
    )
    return list(result.all())


async def song_counts_by_event(
    db: AsyncSession,
    *,
    event_ids: list[uuid.UUID],
) -> dict[uuid.UUID, int]:
    """Возвращает количество песен в сет-листе по каждому событию."""
    if not event_ids:
        return {}
    result = await db.execute(
        select(Setlist.event_id, func.count(SetlistItem.id))
        .join(SetlistItem, SetlistItem.setlist_id == Setlist.id)
        .where(Setlist.event_id.in_(event_ids))
        .group_by(Setlist.event_id)
    )
    return {event_id: count for event_id, count in result.all()}


async def list_materials_to_learn(
    db: AsyncSession,
    *,
    team_ids: list[uuid.UUID],
    role_ids: list[uuid.UUID],
) -> list[Row[tuple[SongMaterial, Song, Team, str | None]]]:
    """Материалы по функциям пользователя во всех его командах.

    Видны общие материалы команды (`team_role_id IS NULL`) и материалы под функции
    пользователя. Возвращает (материал, песня, команда, имя функции|None).
    """
    if not team_ids:
        return []
    result = await db.execute(
        select(SongMaterial, Song, Team, TeamRole.name)
        .join(Song, Song.id == SongMaterial.song_id)
        .join(Team, Team.id == Song.team_id)
        .outerjoin(TeamRole, TeamRole.id == SongMaterial.team_role_id)
        .where(
            Song.team_id.in_(team_ids),
            or_(
                SongMaterial.team_role_id.is_(None),
                SongMaterial.team_role_id.in_(role_ids),
            ),
        )
        .order_by(Team.name.asc(), Song.title.asc())
    )
    # outerjoin делает TeamRole.name опциональным в рантайме (общие материалы).
    return cast(
        "list[Row[tuple[SongMaterial, Song, Team, str | None]]]",
        list(result.all()),
    )
