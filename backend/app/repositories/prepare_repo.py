"""Репозиторий подготовки к служению: prefs, статусы, пометки к секциям."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.event import Event, EventAssignment
from app.models.prepare import (
    EventSongPrepStatus,
    MembershipSongPrefs,
    MembershipSongSectionNote,
)
from app.models.setlist import Setlist, SetlistItem


async def get_prefs(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    song_id: uuid.UUID,
) -> MembershipSongPrefs | None:
    """Возвращает пресет вида участника для песни."""
    result = await db.execute(
        select(MembershipSongPrefs).where(
            MembershipSongPrefs.membership_id == membership_id,
            MembershipSongPrefs.song_id == song_id,
        )
    )
    return result.scalar_one_or_none()


async def upsert_prefs(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    song_id: uuid.UUID,
    prep_view_preset: str,
) -> MembershipSongPrefs:
    """Создаёт или обновляет пресет вида."""
    row = await get_prefs(db, membership_id=membership_id, song_id=song_id)
    if row is None:
        row = MembershipSongPrefs(
            membership_id=membership_id,
            song_id=song_id,
            prep_view_preset=prep_view_preset,
        )
        db.add(row)
    else:
        row.prep_view_preset = prep_view_preset
    await db.flush()
    return row


async def list_prep_statuses_for_event(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    event_id: uuid.UUID,
) -> list[EventSongPrepStatus]:
    """Возвращает все статусы подготовки участника по событию."""
    result = await db.execute(
        select(EventSongPrepStatus).where(
            EventSongPrepStatus.membership_id == membership_id,
            EventSongPrepStatus.event_id == event_id,
        )
    )
    return list(result.scalars().all())


async def get_prep_status(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    event_id: uuid.UUID,
    song_id: uuid.UUID,
) -> EventSongPrepStatus | None:
    """Возвращает статус подготовки песни к событию."""
    result = await db.execute(
        select(EventSongPrepStatus).where(
            EventSongPrepStatus.membership_id == membership_id,
            EventSongPrepStatus.event_id == event_id,
            EventSongPrepStatus.song_id == song_id,
        )
    )
    return result.scalar_one_or_none()


async def upsert_prep_status(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    event_id: uuid.UUID,
    song_id: uuid.UUID,
    status: str,
    mark_visited: bool = False,
) -> EventSongPrepStatus:
    """Создаёт или обновляет статус подготовки."""
    row = await get_prep_status(db, membership_id=membership_id, event_id=event_id, song_id=song_id)
    if row is None:
        row = EventSongPrepStatus(
            membership_id=membership_id,
            event_id=event_id,
            song_id=song_id,
            status=status,
        )
        db.add(row)
    else:
        row.status = status

    if mark_visited and row.visited_at is None:
        from datetime import UTC, datetime

        row.visited_at = datetime.now(UTC)

    await db.flush()
    return row


async def list_section_notes(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    song_id: uuid.UUID,
) -> list[MembershipSongSectionNote]:
    """Возвращает личные пометки к секциям песни."""
    result = await db.execute(
        select(MembershipSongSectionNote)
        .where(
            MembershipSongSectionNote.membership_id == membership_id,
            MembershipSongSectionNote.song_id == song_id,
        )
        .order_by(MembershipSongSectionNote.section_index.asc())
    )
    return list(result.scalars().all())


async def get_section_note(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    song_id: uuid.UUID,
    section_index: int,
) -> MembershipSongSectionNote | None:
    """Возвращает пометку к конкретной секции."""
    result = await db.execute(
        select(MembershipSongSectionNote).where(
            MembershipSongSectionNote.membership_id == membership_id,
            MembershipSongSectionNote.song_id == song_id,
            MembershipSongSectionNote.section_index == section_index,
        )
    )
    return result.scalar_one_or_none()


async def find_active_event_for_song(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    song_id: uuid.UUID,
    now: datetime,
) -> tuple[Event, SetlistItem] | None:
    """Ближайшее будущее служение с назначением, непустым сетом и этой песней."""
    result = await db.execute(
        select(Event, SetlistItem)
        .join(EventAssignment, EventAssignment.event_id == Event.id)
        .join(Setlist, Setlist.event_id == Event.id)
        .join(SetlistItem, SetlistItem.setlist_id == Setlist.id)
        .where(
            Event.team_id == team_id,
            EventAssignment.membership_id == membership_id,
            Event.service_datetime >= now,
            SetlistItem.song_id == song_id,
        )
        .order_by(Event.service_datetime.asc(), SetlistItem.position.asc())
        .limit(1)
    )
    row = result.first()
    if row is None:
        return None
    return row[0], row[1]


async def upsert_section_note(
    db: AsyncSession,
    *,
    membership_id: uuid.UUID,
    song_id: uuid.UUID,
    section_index: int,
    section_title: str,
    note: str,
) -> MembershipSongSectionNote | None:
    """Сохраняет пометку; пустая строка удаляет запись."""
    existing = await get_section_note(
        db,
        membership_id=membership_id,
        song_id=song_id,
        section_index=section_index,
    )
    if not note.strip():
        if existing is not None:
            await db.delete(existing)
            await db.flush()
        return None

    now = datetime.now(UTC)
    if existing is None:
        existing = MembershipSongSectionNote(
            membership_id=membership_id,
            song_id=song_id,
            section_index=section_index,
            section_title=section_title,
            note=note.strip(),
            updated_at=now,
        )
        db.add(existing)
    else:
        existing.section_title = section_title
        existing.note = note.strip()
        existing.updated_at = now

    await db.flush()
    return existing
