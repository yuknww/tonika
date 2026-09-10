"""Репозиторий членства пользователей в командах."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Row, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import AccessLevel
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
        select(MembershipRole.team_role_id).where(MembershipRole.membership_id == membership_id)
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


async def replace_membership_roles(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    roles: list[tuple[uuid.UUID, str, bool, bool]],
) -> None:
    """Полностью заменяет функции участника.

    Args:
        db: сессия БД.
        membership_id: членство, функции которого заменяем.
        roles: список кортежей (team_role_id, kind, can_substitute, is_available).
    """
    new_map = {
        team_role_id: (kind, can_substitute, is_available)
        for team_role_id, kind, can_substitute, is_available in roles
    }
    new_role_ids = set(new_map.keys())

    result = await db.execute(
        select(MembershipRole).where(MembershipRole.membership_id == membership_id)
    )
    existing_rows = list(result.scalars().all())
    existing_ids = {row.team_role_id for row in existing_rows}

    for row in existing_rows:
        if row.team_role_id not in new_role_ids:
            await db.delete(row)
            continue
        kind, can_substitute, is_available = new_map[row.team_role_id]
        row.kind = kind
        row.can_substitute = can_substitute
        row.is_available = is_available

    for team_role_id, (kind, can_substitute, is_available) in new_map.items():
        if team_role_id not in existing_ids:
            db.add(
                MembershipRole(
                    membership_id=membership_id,
                    team_role_id=team_role_id,
                    kind=kind,
                    can_substitute=can_substitute,
                    is_available=is_available,
                )
            )

    await db.flush()


async def delete_membership(db: AsyncSession, *, membership: Membership) -> None:
    """Удаляет членство из команды (hard delete, CASCADE дочерних записей)."""
    await db.delete(membership)
    await db.flush()


async def list_active_ordered(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
) -> list[tuple[uuid.UUID, str]]:
    """Возвращает активные членства команды по возрастанию даты вступления.

    Каждый элемент: (membership_id, access_level). Порядок (joined_at, id) — для
    детерминированного ранжирования при лимитах тарифа («оставляем самых ранних»).
    """
    result = await db.execute(
        select(Membership.id, Membership.access_level)
        .where(Membership.team_id == team_id, Membership.is_active.is_(True))
        .order_by(Membership.joined_at.asc(), Membership.id.asc())
    )
    return list(result.tuples().all())


async def count_by_access_level(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    access_level: str,
) -> int:
    """Считает активных участников команды с указанным access_level."""
    result = await db.execute(
        select(func.count())
        .select_from(Membership)
        .where(
            Membership.team_id == team_id,
            Membership.is_active.is_(True),
            Membership.access_level == access_level,
        )
    )
    return int(result.scalar_one())


async def update_access_level(
    db: AsyncSession,
    *,
    membership: Membership,
    access_level: str,
    changed_at: datetime,
) -> None:
    """Обновляет access_level участника и метку времени смены."""
    membership.access_level = access_level
    membership.access_level_changed_at = changed_at
    await db.flush()


async def demote_owners_except(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    keep_membership_id: uuid.UUID,
    changed_at: datetime,
) -> None:
    """Понижает всех owner команды, кроме указанного членства, до member."""
    result = await db.execute(
        select(Membership).where(
            Membership.team_id == team_id,
            Membership.access_level == AccessLevel.OWNER.value,
            Membership.id != keep_membership_id,
        )
    )
    for membership in result.scalars():
        membership.access_level = AccessLevel.MEMBER.value
        membership.access_level_changed_at = changed_at
    await db.flush()
