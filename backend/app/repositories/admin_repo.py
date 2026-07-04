"""Репозиторий для admin-панели: список аккаунтов (владельцев) и их команд.

Отдельный домен от `user_repo`/`team_repo` — межкомандный взгляд для платформенного
админа (см. docs/architecture/admin.md), а не операции внутри одной команды.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.team import Team
from app.models.user import Subscription, User


async def list_owners(
    db: AsyncSession,
    *,
    search: str | None = None,
) -> list[tuple[User, Subscription | None]]:
    """Возвращает пользователей — владельцев хотя бы одной команды, с их подпиской.

    Отсортировано по имени. `search` — регистронезависимая подстрока по имени.
    """
    owner_ids = select(Team.owner_user_id).distinct().scalar_subquery()
    stmt = (
        select(User, Subscription)
        .where(User.id.in_(owner_ids))
        .outerjoin(Subscription, Subscription.owner_user_id == User.id)
        .order_by(User.display_name.asc())
    )
    if search:
        stmt = stmt.where(User.display_name.ilike(f"%{search}%"))
    result = await db.execute(stmt)
    return list(result.tuples().all())


async def get_owner_with_subscription(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
) -> tuple[User, Subscription | None] | None:
    """Возвращает владельца и его подписку по идентификатору пользователя."""
    result = await db.execute(
        select(User, Subscription)
        .where(User.id == owner_user_id)
        .outerjoin(Subscription, Subscription.owner_user_id == User.id)
    )
    return result.tuples().one_or_none()


async def list_teams_by_owner(db: AsyncSession, *, owner_user_id: uuid.UUID) -> list[Team]:
    """Возвращает команды владельца, отсортированные по имени."""
    result = await db.execute(
        select(Team).where(Team.owner_user_id == owner_user_id).order_by(Team.name.asc())
    )
    return list(result.scalars().all())


async def list_teams_grouped_by_owner(
    db: AsyncSession,
    *,
    owner_ids: list[uuid.UUID],
) -> dict[uuid.UUID, list[tuple[uuid.UUID, str]]]:
    """Возвращает команды (id, name) сгруппированные по владельцу — одним запросом.

    Используется списком аккаунтов admin-панели, чтобы не делать запрос на владельца.
    """
    grouped: dict[uuid.UUID, list[tuple[uuid.UUID, str]]] = {owner_id: [] for owner_id in owner_ids}
    if not owner_ids:
        return grouped

    result = await db.execute(
        select(Team.owner_user_id, Team.id, Team.name)
        .where(Team.owner_user_id.in_(owner_ids))
        .order_by(Team.name.asc())
    )
    for owner_id, team_id, name in result.tuples().all():
        grouped[owner_id].append((team_id, name))
    return grouped
