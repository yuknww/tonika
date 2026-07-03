"""Репозиторий сет-листов и их позиций."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.setlist import Setlist, SetlistItem
from app.models.song import Song


async def create_setlist(db: AsyncSession, *, event_id: uuid.UUID) -> Setlist:
    """Создаёт сет-лист для события."""
    setlist = Setlist(event_id=event_id)
    db.add(setlist)
    await db.flush()
    return setlist


async def get_by_event(db: AsyncSession, *, event_id: uuid.UUID) -> Setlist | None:
    """Возвращает сет-лист события."""
    result = await db.execute(select(Setlist).where(Setlist.event_id == event_id))
    return result.scalar_one_or_none()


async def get_by_public_token(db: AsyncSession, *, public_token: str) -> Setlist | None:
    """Возвращает опубликованный сет-лист по публичному токену."""
    result = await db.execute(
        select(Setlist).where(
            Setlist.public_token == public_token,
            Setlist.is_published.is_(True),
        )
    )
    return result.scalar_one_or_none()


async def get_by_id(db: AsyncSession, *, setlist_id: uuid.UUID) -> Setlist | None:
    """Возвращает сет-лист по идентификатору."""
    result = await db.execute(select(Setlist).where(Setlist.id == setlist_id))
    return result.scalar_one_or_none()


async def list_items(db: AsyncSession, *, setlist_id: uuid.UUID) -> list[SetlistItem]:
    """Возвращает позиции сет-листа по порядку."""
    result = await db.execute(
        select(SetlistItem)
        .where(SetlistItem.setlist_id == setlist_id)
        .order_by(SetlistItem.position.asc())
    )
    return list(result.scalars().all())


async def list_song_titles(db: AsyncSession, *, event_id: uuid.UUID) -> list[str]:
    """Названия песен опубликованного сет-листа события по порядку (для анонсов)."""
    setlist = await get_by_event(db, event_id=event_id)
    if setlist is None or not setlist.is_published:
        return []
    result = await db.execute(
        select(Song.title)
        .join(SetlistItem, SetlistItem.song_id == Song.id)
        .where(SetlistItem.setlist_id == setlist.id)
        .order_by(SetlistItem.position.asc())
    )
    return list(result.scalars().all())


async def get_item(
    db: AsyncSession,
    *,
    setlist_id: uuid.UUID,
    item_id: uuid.UUID,
) -> SetlistItem | None:
    """Возвращает позицию сет-листа по идентификатору."""
    result = await db.execute(
        select(SetlistItem).where(
            SetlistItem.setlist_id == setlist_id,
            SetlistItem.id == item_id,
        )
    )
    return result.scalar_one_or_none()


async def next_position(db: AsyncSession, *, setlist_id: uuid.UUID) -> int:
    """Возвращает следующий свободный порядковый номер для позиции."""
    result = await db.execute(
        select(func.max(SetlistItem.position)).where(SetlistItem.setlist_id == setlist_id)
    )
    current_max = result.scalar_one_or_none()
    return 0 if current_max is None else current_max + 1


async def create_item(
    db: AsyncSession,
    *,
    setlist_id: uuid.UUID,
    song_id: uuid.UUID,
    position: int,
    key: str | None,
    bpm: int | None,
    transition: str | None,
    notes: str | None,
) -> SetlistItem:
    """Создаёт позицию сет-листа."""
    item = SetlistItem(
        setlist_id=setlist_id,
        song_id=song_id,
        position=position,
        key=key,
        bpm=bpm,
        transition=transition,
        notes=notes,
    )
    db.add(item)
    await db.flush()
    return item


async def delete_item(db: AsyncSession, *, item: SetlistItem) -> None:
    """Удаляет позицию сет-листа."""
    await db.delete(item)
    await db.flush()
