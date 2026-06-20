"""Наполнение второй демо-командой «Молодёжная команда».

Часть seed-скрипта (`app.scripts.seed`). Здесь главный пользователь (Тимофей) —
обычный участник (member) с функцией «Клавиши», а владелец команды — Анна. Это даёт
кросс-командные данные для личной Главной `/me/home`: ближайшее/«ждёт ответа»/«моя
неделя» из РАЗНЫХ команд.

Не вызывается из приложения.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import (
    AccessLevel,
    EventAssignmentStatus,
    MembershipRoleKind,
    SubscriptionPlan,
)
from app.models.event import Event, EventAssignment, EventAssignmentRole
from app.models.membership import Membership, MembershipRole
from app.models.setlist import Setlist, SetlistItem
from app.models.team import Team, TeamRole, TeamUsage
from app.models.user import Subscription
from app.scripts.seed_songs import seed_songs

YOUTH_TEAM_NAME = "Молодёжная команда"

# Функции молодёжной команды (team_role).
_YOUTH_ROLES: list[str] = ["Вокал", "Клавиши", "Гитара", "Барабаны", "Звук"]


async def seed_youth_team(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
    member_user_id: uuid.UUID,
) -> uuid.UUID:
    """Создаёт вторую команду, где member_user_id — обычный участник (Клавиши).

    Владелец — owner_user_id (Анна). Создаёт подписку владельца, функции команды,
    членства, песни и ближайшее событие с назначением участника в статусе pending.
    Возвращает id предстоящего события.
    """
    db.add(Subscription(owner_user_id=owner_user_id, plan=SubscriptionPlan.FREE))

    team = Team(name=YOUTH_TEAM_NAME, city="Москва", type="church", owner_user_id=owner_user_id)
    db.add(team)
    await db.flush()
    db.add(TeamUsage(team_id=team.id, member_count=2, song_count=0))

    role_ids: dict[str, uuid.UUID] = {}
    for sort_order, role_name in enumerate(_YOUTH_ROLES):
        role = TeamRole(team_id=team.id, name=role_name, is_default=True, sort_order=sort_order)
        db.add(role)
        await db.flush()
        role_ids[role_name] = role.id

    member_membership_id = await _create_youth_memberships(
        db,
        team_id=team.id,
        owner_user_id=owner_user_id,
        member_user_id=member_user_id,
        role_ids=role_ids,
    )

    song_ids = await seed_songs(
        db,
        team_id=team.id,
        created_by=owner_user_id,
        role_ids=role_ids,
        progress_user_id=member_user_id,
    )
    usage = await db.get(TeamUsage, team.id)
    if usage is not None:
        usage.song_count = len(song_ids)

    event_id = await _seed_youth_event(
        db,
        team_id=team.id,
        created_by=owner_user_id,
        member_membership_id=member_membership_id,
        keys_role_id=role_ids["Клавиши"],
        song_ids=song_ids,
    )
    return event_id


async def _create_youth_memberships(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    owner_user_id: uuid.UUID,
    member_user_id: uuid.UUID,
    role_ids: dict[str, uuid.UUID],
) -> uuid.UUID:
    """Создаёт членства владельца и участника. Возвращает membership_id участника."""
    now = datetime.now(UTC)

    owner_membership = Membership(
        user_id=owner_user_id,
        team_id=team_id,
        access_level=AccessLevel.OWNER,
        is_active=True,
        last_served_at=now - timedelta(days=3),
    )
    db.add(owner_membership)

    member_membership = Membership(
        user_id=member_user_id,
        team_id=team_id,
        access_level=AccessLevel.MEMBER,
        is_active=True,
        last_served_at=now - timedelta(days=14),
    )
    db.add(member_membership)
    await db.flush()

    db.add(
        MembershipRole(
            membership_id=member_membership.id,
            team_role_id=role_ids["Клавиши"],
            kind=MembershipRoleKind.PRIMARY,
            can_substitute=False,
            is_available=True,
        )
    )
    db.add(
        MembershipRole(
            membership_id=owner_membership.id,
            team_role_id=role_ids["Вокал"],
            kind=MembershipRoleKind.PRIMARY,
            can_substitute=False,
            is_available=True,
        )
    )
    return member_membership.id


async def _seed_youth_event(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    created_by: uuid.UUID,
    member_membership_id: uuid.UUID,
    keys_role_id: uuid.UUID,
    song_ids: list[uuid.UUID],
) -> uuid.UUID:
    """Создаёт ближайшее молодёжное служение с сет-листом и pending-назначением участника."""
    now = datetime.now(UTC)
    service_dt = (now + timedelta(days=4)).replace(hour=18, minute=45, second=0, microsecond=0)

    event = Event(
        team_id=team_id,
        title="Молодёжное служение",
        type="service",
        service_datetime=service_dt,
        soundcheck_datetime=service_dt - timedelta(hours=1, minutes=5),
        location="Молодёжный зал",
        notes="Сбор за 20 минут до саундчека.",
        created_by=created_by,
    )
    db.add(event)
    await db.flush()

    setlist = Setlist(
        event_id=event.id,
        notes="Акустический блок в начале.",
        is_published=True,
        public_token=uuid.uuid4().hex,
    )
    db.add(setlist)
    await db.flush()
    keys = ["E", "A", "D"]
    for position, song_id in enumerate(song_ids[:3]):
        db.add(
            SetlistItem(
                setlist_id=setlist.id,
                song_id=song_id,
                position=position,
                key=keys[position % len(keys)],
                bpm=70 + position * 4,
            )
        )

    # Тимофей ждёт ответа на молодёжном служении (кросс-командный блок «ждёт ответа»).
    assignment = EventAssignment(
        event_id=event.id,
        membership_id=member_membership_id,
        status=EventAssignmentStatus.PENDING,
        created_by=created_by,
    )
    db.add(assignment)
    await db.flush()
    db.add(EventAssignmentRole(assignment_id=assignment.id, team_role_id=keys_role_id))
    return event.id
