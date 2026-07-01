"""Рантайм-построитель изолированного демо-окружения для одного гостя.

Вызывается из `/auth/demo-login`: создаёт одноразового владельца-гостя (`is_demo`),
двух «участников» и персональную демо-команду с песнями, служением, репетицией,
сет-листом и назначениями. Всё в текущей транзакции; коммит — на стороне вызывающего.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.demo.events import seed_events
from app.demo.roster import MEMBER_ROLES, TEAM_ROLES
from app.demo.songs import seed_songs
from app.models.enums import AccessLevel, SubscriptionPlan
from app.models.membership import Membership, MembershipRole
from app.models.team import Team, TeamRole, TeamUsage
from app.models.user import Subscription, User

logger = logging.getLogger(__name__)

DEMO_TEAM_NAME = "Демо-команда"

# Отображаемые имена демо-пользователей по каноническому ключу состава (см. roster).
# Владелец-гость назван «Гость»; остальные — как участники команды.
_DISPLAY_NAMES: dict[str, str] = {
    "Тимофей": "Гость",
    "Анна": "Анна",
    "Сергей": "Сергей",
}

# Уровень доступа каждого демо-участника в команде.
_ACCESS_LEVELS: dict[str, str] = {
    "Тимофей": AccessLevel.OWNER,
    "Анна": AccessLevel.LEADER,
    "Сергей": AccessLevel.MEMBER,
}


async def create_demo_environment(db: AsyncSession) -> User:
    """Создаёт изолированную демо-команду и возвращает владельца-гостя.

    Не коммитит — транзакцию завершает вызывающий (обычно `AuthService.demo_login`).
    """
    users = await _create_demo_users(db)
    owner = users["Тимофей"]

    team_id, role_ids = await _create_demo_team(db, owner_id=owner.id)
    membership_ids = await _create_demo_memberships(
        db, team_id=team_id, users=users, role_ids=role_ids
    )

    song_ids = await seed_songs(
        db,
        team_id=team_id,
        created_by=owner.id,
        role_ids=role_ids,
        progress_user_id=owner.id,
    )
    usage = await db.get(TeamUsage, team_id)
    if usage is not None:
        usage.song_count = len(song_ids)

    await seed_events(
        db,
        team_id=team_id,
        created_by=owner.id,
        memberships=membership_ids,
        role_ids=role_ids,
        song_ids=song_ids,
    )

    await db.flush()
    logger.info(
        "Создано демо-окружение",
        extra={"team_id": str(team_id), "owner_id": str(owner.id)},
    )
    return owner


async def _create_demo_users(db: AsyncSession) -> dict[str, User]:
    """Создаёт демо-пользователей (`is_demo`) без идентичностей входа. Ключ — канон. имя."""
    users: dict[str, User] = {}
    for name in MEMBER_ROLES:
        user = User(display_name=_DISPLAY_NAMES[name], is_demo=True)
        db.add(user)
        await db.flush()
        users[name] = user
    return users


async def _create_demo_team(
    db: AsyncSession, *, owner_id: uuid.UUID
) -> tuple[uuid.UUID, dict[str, uuid.UUID]]:
    """Создаёт команду, подписку владельца, счётчики и функции. Возвращает (team_id, roles)."""
    db.add(Subscription(owner_user_id=owner_id, plan=SubscriptionPlan.FREE))

    team = Team(name=DEMO_TEAM_NAME, city="Москва", type="church", owner_user_id=owner_id)
    db.add(team)
    await db.flush()

    db.add(TeamUsage(team_id=team.id, member_count=len(MEMBER_ROLES), song_count=0))

    role_ids: dict[str, uuid.UUID] = {}
    for sort_order, role_name in enumerate(TEAM_ROLES):
        role = TeamRole(team_id=team.id, name=role_name, is_default=True, sort_order=sort_order)
        db.add(role)
        await db.flush()
        role_ids[role_name] = role.id
    return team.id, role_ids


async def _create_demo_memberships(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    users: dict[str, User],
    role_ids: dict[str, uuid.UUID],
) -> dict[str, uuid.UUID]:
    """Создаёт членства и их функции. Возвращает канон. имя -> membership_id."""
    now = datetime.now(UTC)
    last_served = {
        "Тимофей": now - timedelta(days=7),
        "Анна": None,
        "Сергей": now - timedelta(days=30),
    }
    membership_ids: dict[str, uuid.UUID] = {}
    for name, user in users.items():
        membership = Membership(
            user_id=user.id,
            team_id=team_id,
            access_level=_ACCESS_LEVELS[name],
            is_active=True,
            last_served_at=last_served[name],
        )
        db.add(membership)
        await db.flush()
        membership_ids[name] = membership.id

        for role_name, kind, can_sub, is_avail in MEMBER_ROLES[name]:
            db.add(
                MembershipRole(
                    membership_id=membership.id,
                    team_role_id=role_ids[role_name],
                    kind=kind,
                    can_substitute=can_sub,
                    is_available=is_avail,
                )
            )
    return membership_ids
