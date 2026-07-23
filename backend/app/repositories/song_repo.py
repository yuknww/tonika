"""Репозиторий песен, версий и источников."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import EventType
from app.models.event import Event
from app.models.setlist import Setlist, SetlistItem
from app.models.song import Song, SongSource, SongVersion


async def create_song(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    title: str,
    artist: str | None,
    language: str | None,
    original_key: str | None,
    default_key: str | None,
    bpm: int | None,
    meter: str | None,
    tags: list[str],
    created_by: uuid.UUID,
) -> Song:
    """Создаёт песню."""
    song = Song(
        team_id=team_id,
        title=title,
        artist=artist,
        language=language,
        original_key=original_key,
        default_key=default_key,
        bpm=bpm,
        meter=meter,
        tags=tags,
        created_by=created_by,
    )
    db.add(song)
    await db.flush()
    return song


async def list_for_team(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    query: str | None = None,
) -> list[Song]:
    """Возвращает песни команды; при `query` фильтрует по названию/исполнителю."""
    stmt = select(Song).where(Song.team_id == team_id)
    if query:
        pattern = f"%{query}%"
        stmt = stmt.where(Song.title.ilike(pattern) | Song.artist.ilike(pattern))
    stmt = stmt.order_by(Song.title.asc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def last_sung_at_by_song_ids(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    song_ids: list[uuid.UUID],
    now: datetime,
) -> dict[uuid.UUID, datetime]:
    """MAX(service_datetime) по прошедшим служениям, где песня была в сет-листе.

    Репетиции (`type=rehearsal`) не учитываются. `type IS NULL` считаем служением
    (старые записи без явного типа).
    """
    if not song_ids:
        return {}

    stmt = (
        select(SetlistItem.song_id, func.max(Event.service_datetime))
        .join(Setlist, Setlist.id == SetlistItem.setlist_id)
        .join(Event, Event.id == Setlist.event_id)
        .where(
            SetlistItem.song_id.in_(song_ids),
            Event.team_id == team_id,
            Event.type.is_distinct_from(EventType.REHEARSAL),
            Event.service_datetime <= now,
        )
        .group_by(SetlistItem.song_id)
    )
    result = await db.execute(stmt)
    return {song_id: sung_at for song_id, sung_at in result.all() if sung_at is not None}


async def get_by_id(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    song_id: uuid.UUID,
) -> Song | None:
    """Возвращает песню команды по идентификатору."""
    result = await db.execute(select(Song).where(Song.team_id == team_id, Song.id == song_id))
    return result.scalar_one_or_none()


async def list_ids_by_created(db: AsyncSession, *, team_id: uuid.UUID) -> list[uuid.UUID]:
    """Возвращает id песен команды по возрастанию даты создания (для лимитов тарифа)."""
    result = await db.execute(
        select(Song.id)
        .where(Song.team_id == team_id)
        .order_by(Song.created_at.asc(), Song.id.asc())
    )
    return list(result.scalars().all())


async def delete_song(db: AsyncSession, *, song: Song) -> None:
    """Удаляет песню (версии и источники удаляются каскадом)."""
    await db.delete(song)
    await db.flush()


async def list_versions(db: AsyncSession, *, song_id: uuid.UUID) -> list[SongVersion]:
    """Возвращает версии песни (основная — первой)."""
    result = await db.execute(
        select(SongVersion)
        .where(SongVersion.song_id == song_id)
        .order_by(SongVersion.is_primary.desc(), SongVersion.created_at.asc())
    )
    return list(result.scalars().all())


async def get_primary_version(
    db: AsyncSession,
    *,
    song_id: uuid.UUID,
) -> SongVersion | None:
    """Возвращает основную версию песни, если она есть."""
    result = await db.execute(
        select(SongVersion).where(
            SongVersion.song_id == song_id,
            SongVersion.is_primary.is_(True),
        )
    )
    return result.scalar_one_or_none()


async def create_version(
    db: AsyncSession,
    *,
    song_id: uuid.UUID,
    content: str,
    key: str | None,
    notes: str | None,
    is_primary: bool,
) -> SongVersion:
    """Создаёт версию текста с аккордами."""
    version = SongVersion(
        song_id=song_id,
        content=content,
        key=key,
        notes=notes,
        is_primary=is_primary,
    )
    db.add(version)
    await db.flush()
    return version


async def list_sources(db: AsyncSession, *, song_id: uuid.UUID) -> list[SongSource]:
    """Возвращает источники песни."""
    result = await db.execute(
        select(SongSource)
        .where(SongSource.song_id == song_id)
        .order_by(SongSource.created_at.asc())
    )
    return list(result.scalars().all())


async def create_source(
    db: AsyncSession,
    *,
    song_id: uuid.UUID,
    type_: str,
    url: str | None,
    title: str | None,
    artist: str | None,
    original_key: str | None,
    team_key: str | None,
    notes: str | None,
) -> SongSource:
    """Создаёт источник/оригинал песни."""
    source = SongSource(
        song_id=song_id,
        type=type_,
        url=url,
        title=title,
        artist=artist,
        original_key=original_key,
        team_key=team_key,
        notes=notes,
    )
    db.add(source)
    await db.flush()
    return source


async def get_source(
    db: AsyncSession,
    *,
    song_id: uuid.UUID,
    source_id: uuid.UUID,
) -> SongSource | None:
    """Возвращает источник песни по идентификатору."""
    result = await db.execute(
        select(SongSource).where(
            SongSource.song_id == song_id,
            SongSource.id == source_id,
        )
    )
    return result.scalar_one_or_none()


async def delete_source(db: AsyncSession, *, source: SongSource) -> None:
    """Удаляет источник песни."""
    await db.delete(source)
    await db.flush()
