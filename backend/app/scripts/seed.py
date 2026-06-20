"""Идемпотентное наполнение БД демо-данными для локальной разработки фронта.

Запуск: ``python -m app.scripts.seed`` (против поднятой docker-БД).

Скрипт повторно-безопасен: при старте удаляет прежние демо-данные (команда и демо-
пользователи с их каскадами) и создаёт их заново. Наполняет экраны: Главная участника,
Список служений, Детали служения, Песня, Live, Команды и экран лидера.

Инварианты домена (см. docs/architecture/domain-model.md): на событие назначается
Membership; ровно один access_level и несколько team_role у членства; аккорды — ChordPro.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import setup_logging
from app.db.session import async_session_factory, engine
from app.models.enums import (
    AccessLevel,
    AuthProvider,
    MembershipRoleKind,
    NotificationPreferenceKind,
    SubscriptionPlan,
)
from app.models.event import EventAssignmentRole
from app.models.membership import Membership, MembershipRole
from app.models.notification import NotificationPreference
from app.models.setlist import SetlistItem
from app.models.song import Song
from app.models.team import Team, TeamRole, TeamUsage
from app.models.user import AuthIdentity, Subscription, User
from app.scripts.seed_events import seed_events
from app.scripts.seed_songs import seed_songs
from app.scripts.seed_youth import YOUTH_TEAM_NAME, seed_youth_team

logger = logging.getLogger(__name__)

TEAM_NAME = "Основная команда"

# Демо-пользователи: (display_name, telegram_id, access_level в команде).
_DEMO_USERS: list[tuple[str, str, str]] = [
    ("Тимофей", "1001", AccessLevel.OWNER),
    ("Анна", "1002", AccessLevel.LEADER),
    ("Сергей", "1003", AccessLevel.MEMBER),
]

# Стандартные функции демо-команды (team_role).
_TEAM_ROLES: list[str] = ["Барабаны", "Вокал", "Клавиши", "Гитара", "Бас", "Звук"]

# Функции участников: name -> [(role_name, kind, can_substitute, is_available)].
_MEMBER_ROLES: dict[str, list[tuple[str, str, bool, bool]]] = {
    "Тимофей": [
        ("Барабаны", MembershipRoleKind.PRIMARY, False, True),
        ("Вокал", MembershipRoleKind.SECONDARY, True, True),
    ],
    "Анна": [
        ("Вокал", MembershipRoleKind.PRIMARY, False, True),
        ("Клавиши", MembershipRoleKind.SECONDARY, True, True),
    ],
    "Сергей": [
        ("Гитара", MembershipRoleKind.PRIMARY, False, True),
        ("Бас", MembershipRoleKind.SECONDARY, True, False),
    ],
}


async def _cleanup(db: AsyncSession) -> None:
    """Удаляет прежние демо-данные строго идемпотентно (повторный прогон не падает).

    Каскад БД на уровне FK покрывает почти всё (команда → роли/события/песни/членства,
    пользователь → идентичности/подписки). Но две связи объявлены ON DELETE RESTRICT и
    блокируют bulk-удаление команд:
    `event_assignment_roles.team_role_id → team_roles` и `setlist_items.song_id → songs`.
    Поэтому сначала удаляем эти RESTRICT-зависимости, затем команды (FK owner — RESTRICT,
    поэтому раньше пользователей), затем пользователей — остальное уходит каскадом.
    """
    identifiers = [tg_id for _, tg_id, _ in _DEMO_USERS]
    rows = await db.execute(
        select(AuthIdentity.user_id).where(
            AuthIdentity.provider == AuthProvider.TELEGRAM,
            AuthIdentity.identifier.in_(identifiers),
        )
    )
    user_ids = list(rows.scalars().all())

    # Подзапросы по удаляемым командам (по владельцу-демо-юзеру или по имени).
    team_ids = select(Team.id).where(
        or_(
            Team.owner_user_id.in_(user_ids),
            Team.name.in_([TEAM_NAME, YOUTH_TEAM_NAME]),
        )
    )
    team_role_ids = select(TeamRole.id).where(TeamRole.team_id.in_(team_ids))
    song_ids = select(Song.id).where(Song.team_id.in_(team_ids))

    # 1. Снимаем RESTRICT-зависимости, иначе каскад при удалении команд упрётся в них.
    await db.execute(
        delete(EventAssignmentRole).where(EventAssignmentRole.team_role_id.in_(team_role_ids))
    )
    await db.execute(delete(SetlistItem).where(SetlistItem.song_id.in_(song_ids)))

    # 2. Команды — каскад удалит team_roles, события, песни, членства, каналы и пр.
    await db.execute(delete(Team).where(Team.id.in_(team_ids)))

    # 3. Пользователи — каскад удалит идентичности, подписки, прогресс, личные настройки.
    if user_ids:
        await db.execute(delete(User).where(User.id.in_(user_ids)))
    await db.flush()


async def _create_users(db: AsyncSession) -> dict[str, uuid.UUID]:
    """Создаёт демо-пользователей с telegram-идентичностью. Возвращает name -> user_id."""
    now = datetime.now(UTC)
    user_ids: dict[str, uuid.UUID] = {}
    for name, tg_id, _ in _DEMO_USERS:
        user = User(display_name=name)
        db.add(user)
        await db.flush()
        db.add(
            AuthIdentity(
                user_id=user.id,
                provider=AuthProvider.TELEGRAM,
                identifier=tg_id,
                verified_at=now,
                # Главный пользователь «нажал Start» — боту можно писать в ЛС.
                bot_started_at=now if tg_id == "1001" else None,
            )
        )
        user_ids[name] = user.id
    return user_ids


async def _create_team(
    db: AsyncSession, *, owner_id: uuid.UUID
) -> tuple[uuid.UUID, dict[str, uuid.UUID]]:
    """Создаёт команду, подписку владельца, счётчики и функции. Возвращает (team_id, roles)."""
    db.add(Subscription(owner_user_id=owner_id, plan=SubscriptionPlan.FREE))

    team = Team(name=TEAM_NAME, city="Москва", type="church", owner_user_id=owner_id)
    db.add(team)
    await db.flush()

    db.add(TeamUsage(team_id=team.id, member_count=len(_DEMO_USERS), song_count=0))

    role_ids: dict[str, uuid.UUID] = {}
    for sort_order, role_name in enumerate(_TEAM_ROLES):
        role = TeamRole(team_id=team.id, name=role_name, is_default=True, sort_order=sort_order)
        db.add(role)
        await db.flush()
        role_ids[role_name] = role.id
    return team.id, role_ids


async def _create_memberships(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    user_ids: dict[str, uuid.UUID],
    role_ids: dict[str, uuid.UUID],
) -> dict[str, uuid.UUID]:
    """Создаёт членства и их функции. Возвращает name -> membership_id."""
    now = datetime.now(UTC)
    # Разные истории служений: владелец служил недавно, лидер — ни разу, участник — давно.
    last_served = {
        "Тимофей": now - timedelta(days=7),
        "Анна": None,
        "Сергей": now - timedelta(days=30),
    }
    membership_ids: dict[str, uuid.UUID] = {}
    for name, _tg_id, access_level in _DEMO_USERS:
        membership = Membership(
            user_id=user_ids[name],
            team_id=team_id,
            access_level=access_level,
            is_active=True,
            last_served_at=last_served[name],
        )
        db.add(membership)
        await db.flush()
        membership_ids[name] = membership.id

        for role_name, kind, can_sub, is_avail in _MEMBER_ROLES[name]:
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


async def _create_preferences(db: AsyncSession, *, team_id: uuid.UUID, user_id: uuid.UUID) -> None:
    """Создаёт дефолтные настройки уведомлений главного пользователя (via_telegram)."""
    for kind in NotificationPreferenceKind:
        db.add(
            NotificationPreference(
                user_id=user_id,
                team_id=team_id,
                kind=kind,
                via_telegram=True,
                via_email=False,
            )
        )


async def run_seed(db: AsyncSession) -> uuid.UUID:
    """Наполняет БД демо-данными в одной транзакции. Возвращает team_id."""
    await _cleanup(db)

    user_ids = await _create_users(db)
    owner_id = user_ids["Тимофей"]
    team_id, role_ids = await _create_team(db, owner_id=owner_id)
    membership_ids = await _create_memberships(
        db, team_id=team_id, user_ids=user_ids, role_ids=role_ids
    )
    await _create_preferences(db, team_id=team_id, user_id=owner_id)

    song_ids = await seed_songs(
        db,
        team_id=team_id,
        created_by=owner_id,
        role_ids=role_ids,
        progress_user_id=owner_id,
    )
    usage = await db.get(TeamUsage, team_id)
    if usage is not None:
        usage.song_count = len(song_ids)

    event_id = await seed_events(
        db,
        team_id=team_id,
        created_by=owner_id,
        memberships=membership_ids,
        role_ids=role_ids,
        song_ids=song_ids,
    )

    # Вторая команда: Тимофей здесь обычный участник (Клавиши), владелец — Анна.
    # Даёт кросс-командные данные для личной Главной `/me/home`.
    youth_event_id = await seed_youth_team(
        db,
        owner_user_id=user_ids["Анна"],
        member_user_id=owner_id,
    )

    await db.commit()
    logger.info(
        "Демо-данные созданы",
        extra={
            "team_id": str(team_id),
            "upcoming_event_id": str(event_id),
            "youth_upcoming_event_id": str(youth_event_id),
        },
    )
    return team_id


async def _main() -> None:
    """Точка входа: открывает сессию, наполняет данные, освобождает движок."""
    setup_logging(debug=True)
    async with async_session_factory() as db:
        team_id = await run_seed(db)
    await engine.dispose()
    logger.info("Seed завершён", extra={"team_id": str(team_id)})


if __name__ == "__main__":
    asyncio.run(_main())
