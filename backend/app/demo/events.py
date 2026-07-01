"""Наполнение демо-событиями: служения, репетиция, сет-лист и назначения.

Построитель переиспользуется seed-скриптом (`app.scripts.seed`) и рантайм-демо
(`/auth/demo-login`). Чистые функции без побочных зависимостей от приложения.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import EventAssignmentStatus
from app.models.event import Event, EventAssignment, EventAssignmentRole
from app.models.setlist import Setlist, SetlistItem


async def seed_events(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    created_by: uuid.UUID,
    memberships: dict[str, uuid.UUID],
    role_ids: dict[str, uuid.UUID],
    song_ids: list[uuid.UUID],
) -> uuid.UUID:
    """Создаёт ближайшее служение, репетицию и прошедшее служение.

    Наполняет ближайшее событие сет-листом и назначениями. Возвращает id ближайшего
    служения (для отчёта/проверок).
    """
    now = datetime.now(UTC)
    service_dt = (now + timedelta(days=2)).replace(minute=0, second=0, microsecond=0)

    upcoming = Event(
        team_id=team_id,
        title="Воскресное служение",
        type="service",
        service_datetime=service_dt,
        soundcheck_datetime=service_dt - timedelta(hours=1, minutes=30),
        location="Главный зал",
        notes="Сбор за 30 минут до саундчека.",
        created_by=created_by,
    )
    past = Event(
        team_id=team_id,
        title="Воскресное служение (прошлое)",
        type="service",
        service_datetime=(now - timedelta(days=7)).replace(
            hour=10, minute=0, second=0, microsecond=0
        ),
        location="Главный зал",
        created_by=created_by,
    )
    db.add_all([upcoming, past])
    await db.flush()

    # Репетиция — отдельное событие, связанное со служением.
    rehearsal = Event(
        team_id=team_id,
        title="Репетиция перед служением",
        type="rehearsal",
        service_event_id=upcoming.id,
        service_datetime=(now + timedelta(days=1)).replace(
            hour=19, minute=0, second=0, microsecond=0
        ),
        location="Репетиционная",
        notes="Прогон сет-листа воскресенья.",
        created_by=created_by,
    )
    db.add(rehearsal)
    await db.flush()

    await _seed_setlist(
        db,
        event_id=upcoming.id,
        memberships=memberships,
        song_ids=song_ids,
    )
    await _seed_assignments(
        db,
        event_id=upcoming.id,
        created_by=created_by,
        memberships=memberships,
        role_ids=role_ids,
        now=now,
    )
    # Назначения на репетицию — чтобы она была видна в «Моей неделе».
    await _seed_assignments(
        db,
        event_id=rehearsal.id,
        created_by=created_by,
        memberships=memberships,
        role_ids=role_ids,
        now=now,
    )
    await _seed_past_assignments(
        db,
        event_id=past.id,
        created_by=created_by,
        memberships=memberships,
        role_ids=role_ids,
        served_at=past.service_datetime,
    )
    return upcoming.id


async def _seed_setlist(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
    memberships: dict[str, uuid.UUID],
    song_ids: list[uuid.UUID],
) -> None:
    """Создаёт опубликованный сет-лист ближайшего события с позициями."""
    setlist = Setlist(
        event_id=event_id,
        notes="Между 2 и 3 — без паузы.",
        is_published=True,
        public_token=uuid.uuid4().hex,
    )
    db.add(setlist)
    await db.flush()

    keys = ["G", "D", "C", "A"]
    transitions = ["проигрыш 4 такта", "без паузы", "модуляция в A", None]
    for position, song_id in enumerate(song_ids):
        db.add(
            SetlistItem(
                setlist_id=setlist.id,
                song_id=song_id,
                position=position,
                key=keys[position % len(keys)],
                bpm=72 + position * 4,
                transition=transitions[position % len(transitions)],
            )
        )


async def _seed_assignments(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
    created_by: uuid.UUID,
    memberships: dict[str, uuid.UUID],
    role_ids: dict[str, uuid.UUID],
    now: datetime,
) -> None:
    """Назначает участников на ближайшее событие с разными статусами.

    Тимофей — Барабаны, статус «нет ответа» (pending), чтобы было что подтверждать.
    """
    plan: list[tuple[str, str, str]] = [
        ("Тимофей", "Барабаны", EventAssignmentStatus.PENDING),
        ("Анна", "Вокал", EventAssignmentStatus.CONFIRMED),
        ("Сергей", "Гитара", EventAssignmentStatus.DECLINED),
    ]
    for member_name, role_name, status in plan:
        responded = None if status == EventAssignmentStatus.PENDING else now
        comment = "Не смогу в это воскресенье" if status == EventAssignmentStatus.DECLINED else None
        await _add_assignment(
            db,
            event_id=event_id,
            membership_id=memberships[member_name],
            role_id=role_ids[role_name],
            status=status,
            created_by=created_by,
            responded_at=responded,
            comment=comment,
        )


async def _seed_past_assignments(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
    created_by: uuid.UUID,
    memberships: dict[str, uuid.UUID],
    role_ids: dict[str, uuid.UUID],
    served_at: datetime,
) -> None:
    """Назначения на прошедшее служение (все подтверждены) — для истории служений."""
    plan: list[tuple[str, str]] = [("Тимофей", "Барабаны"), ("Анна", "Вокал")]
    for member_name, role_name in plan:
        await _add_assignment(
            db,
            event_id=event_id,
            membership_id=memberships[member_name],
            role_id=role_ids[role_name],
            status=EventAssignmentStatus.CONFIRMED,
            created_by=created_by,
            responded_at=served_at,
            comment=None,
        )


async def _add_assignment(
    db: AsyncSession,
    *,
    event_id: uuid.UUID,
    membership_id: uuid.UUID,
    role_id: uuid.UUID,
    status: str,
    created_by: uuid.UUID,
    responded_at: datetime | None,
    comment: str | None,
) -> None:
    """Создаёт назначение и его функцию (event_role) на событие."""
    assignment = EventAssignment(
        event_id=event_id,
        membership_id=membership_id,
        status=status,
        comment=comment,
        responded_at=responded_at,
        created_by=created_by,
    )
    db.add(assignment)
    await db.flush()
    db.add(EventAssignmentRole(assignment_id=assignment.id, team_role_id=role_id))
