"""Репозиторий членства пользователей в командах."""

from __future__ import annotations

import uuid

from sqlalchemy import Row, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.membership import Membership, MembershipRole
from app.models.team import TeamRole
from app.models.user import User


async def create(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    team_id: uuid.UUID,
    access_level: str,
) -> Membership:
    """Создаёт членство пользователя в команде."""
    membership = Membership(
        user_id=user_id,
        team_id=team_id,
        access_level=access_level,
    )
    db.add(membership)
    await db.flush()
    return membership


async def get_by_user_team(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    team_id: uuid.UUID,
) -> Membership | None:
    """Возвращает членство пользователя в конкретной команде."""
    result = await db.execute(
        select(Membership).where(
            Membership.user_id == user_id,
            Membership.team_id == team_id,
        )
    )
    return result.scalar_one_or_none()


async def get_by_id(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
) -> Membership | None:
    """Возвращает членство по идентификатору."""
    result = await db.execute(select(Membership).where(Membership.id == membership_id))
    return result.scalar_one_or_none()


async def list_for_user(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
) -> list[Membership]:
    """Возвращает все членства пользователя."""
    result = await db.execute(select(Membership).where(Membership.user_id == user_id))
    return list(result.scalars().all())


async def list_role_ids(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
) -> list[uuid.UUID]:
    """Возвращает идентификаторы функций (team_role_id) участника."""
    result = await db.execute(
        select(MembershipRole.team_role_id).where(
            MembershipRole.membership_id == membership_id
        )
    )
    return list(result.scalars().all())


async def list_members(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
) -> list[tuple[Membership, User]]:
    """Возвращает участников команды вместе с их пользователями."""
    result = await db.execute(
        select(Membership, User)
        .join(User, User.id == Membership.user_id)
        .where(Membership.team_id == team_id)
        .order_by(User.display_name.asc())
    )
    return list(result.tuples().all())


async def get_member_with_user(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
) -> tuple[Membership, User] | None:
    """Возвращает участника с пользователем по идентификатору членства."""
    result = await db.execute(
        select(Membership, User)
        .join(User, User.id == Membership.user_id)
        .where(Membership.id == membership_id)
    )
    row = result.tuples().first()
    return row if row is None else (row[0], row[1])


async def list_member_roles(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
) -> list[Row[tuple[uuid.UUID, uuid.UUID, str, str, bool, bool]]]:
    """Возвращает функции всех участников команды с метаданными.

    Каждая строка: (membership_id, team_role_id, role_name, kind,
    can_substitute, is_available).
    """
    result = await db.execute(
        select(
            MembershipRole.membership_id,
            MembershipRole.team_role_id,
            TeamRole.name,
            MembershipRole.kind,
            MembershipRole.can_substitute,
            MembershipRole.is_available,
        )
        .join(Membership, Membership.id == MembershipRole.membership_id)
        .join(TeamRole, TeamRole.id == MembershipRole.team_role_id)
        .where(Membership.team_id == team_id)
    )
    return list(result.all())
