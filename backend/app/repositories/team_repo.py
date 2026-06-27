"""Репозиторий команд, функций команды и счётчиков использования."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import DEFAULT_TEAM_ROLES
from app.models.membership import Membership
from app.models.team import Team, TeamRole, TeamUsage


async def create_team(
    db: AsyncSession,
    *,
    name: str,
    city: str | None,
    type_: str | None,
    owner_user_id: uuid.UUID,
) -> Team:
    """Создаёт команду."""
    team = Team(name=name, city=city, type=type_, owner_user_id=owner_user_id)
    db.add(team)
    await db.flush()
    return team


async def get_by_id(db: AsyncSession, *, team_id: uuid.UUID) -> Team | None:
    """Возвращает команду по идентификатору."""
    result = await db.execute(select(Team).where(Team.id == team_id))
    return result.scalar_one_or_none()


async def get_by_id_for_update(db: AsyncSession, *, team_id: uuid.UUID) -> Team | None:
    """Возвращает команду с блокировкой строки (SELECT FOR UPDATE)."""
    result = await db.execute(select(Team).where(Team.id == team_id).with_for_update())
    return result.scalar_one_or_none()


async def list_for_user(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
) -> list[tuple[Team, str, datetime | None]]:
    """Возвращает активные команды пользователя с уровнем доступа в каждой."""
    result = await db.execute(
        select(Team, Membership.access_level, Membership.access_level_changed_at)
        .join(Membership, Membership.team_id == Team.id)
        .where(
            Membership.user_id == user_id,
            Membership.is_active.is_(True),
        )
    )
    return list(result.tuples().all())


async def create_default_roles(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
) -> list[TeamRole]:
    """Создаёт стандартный набор функций команды."""
    roles = [
        TeamRole(
            team_id=team_id,
            name=name,
            is_default=True,
            sort_order=index,
        )
        for index, name in enumerate(DEFAULT_TEAM_ROLES)
    ]
    db.add_all(roles)
    await db.flush()
    return roles


async def create_usage(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    member_count: int = 0,
) -> TeamUsage:
    """Создаёт запись счётчиков использования для команды."""
    usage = TeamUsage(team_id=team_id, member_count=member_count)
    db.add(usage)
    await db.flush()
    return usage


async def get_usage(db: AsyncSession, *, team_id: uuid.UUID) -> TeamUsage | None:
    """Возвращает счётчики использования команды."""
    result = await db.execute(select(TeamUsage).where(TeamUsage.team_id == team_id))
    return result.scalar_one_or_none()


async def list_roles(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    include_archived: bool = False,
) -> list[TeamRole]:
    """Возвращает функции команды, отсортированные по порядку."""
    stmt = select(TeamRole).where(TeamRole.team_id == team_id)
    if not include_archived:
        stmt = stmt.where(TeamRole.archived_at.is_(None))
    stmt = stmt.order_by(TeamRole.sort_order.asc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_role(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    role_id: uuid.UUID,
) -> TeamRole | None:
    """Возвращает функцию команды по идентификатору в рамках команды."""
    result = await db.execute(
        select(TeamRole).where(
            TeamRole.team_id == team_id,
            TeamRole.id == role_id,
        )
    )
    return result.scalar_one_or_none()


async def update_owner(
    db: AsyncSession,
    *,
    team: Team,
    owner_user_id: uuid.UUID,
) -> None:
    """Передаёт владение командой другому пользователю."""
    team.owner_user_id = owner_user_id
    await db.flush()
