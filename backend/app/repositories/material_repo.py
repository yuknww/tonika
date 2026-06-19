"""Репозиторий материалов песни и прогресса участника."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.material import MaterialProgress, SongMaterial


async def create_material(
    db: AsyncSession,
    *,
    song_id: uuid.UUID,
    kind: str,
    title: str,
    team_role_id: uuid.UUID | None,
    url: str | None,
    file_id: uuid.UUID | None,
    note: str | None,
    created_by: uuid.UUID,
) -> SongMaterial:
    """Создаёт материал/разбор по песне."""
    material = SongMaterial(
        song_id=song_id,
        kind=kind,
        title=title,
        team_role_id=team_role_id,
        url=url,
        file_id=file_id,
        note=note,
        created_by=created_by,
    )
    db.add(material)
    await db.flush()
    return material


async def list_for_song(db: AsyncSession, *, song_id: uuid.UUID) -> list[SongMaterial]:
    """Возвращает все материалы песни."""
    result = await db.execute(
        select(SongMaterial)
        .where(SongMaterial.song_id == song_id)
        .order_by(SongMaterial.created_at.asc())
    )
    return list(result.scalars().all())


async def list_for_songs(
    db: AsyncSession,
    *,
    song_ids: list[uuid.UUID],
) -> list[SongMaterial]:
    """Возвращает материалы для набора песен (для live-подсказок)."""
    if not song_ids:
        return []
    result = await db.execute(
        select(SongMaterial).where(SongMaterial.song_id.in_(song_ids))
    )
    return list(result.scalars().all())


async def get_by_id(
    db: AsyncSession,
    *,
    material_id: uuid.UUID,
) -> SongMaterial | None:
    """Возвращает материал по идентификатору."""
    result = await db.execute(
        select(SongMaterial).where(SongMaterial.id == material_id)
    )
    return result.scalar_one_or_none()


async def delete_material(db: AsyncSession, *, material: SongMaterial) -> None:
    """Удаляет материал (прогресс удаляется каскадом)."""
    await db.delete(material)
    await db.flush()


async def get_progress(
    db: AsyncSession,
    *,
    material_id: uuid.UUID,
    user_id: uuid.UUID,
) -> MaterialProgress | None:
    """Возвращает прогресс пользователя по материалу."""
    result = await db.execute(
        select(MaterialProgress).where(
            MaterialProgress.material_id == material_id,
            MaterialProgress.user_id == user_id,
        )
    )
    return result.scalar_one_or_none()


async def list_progress_for_user(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    material_ids: list[uuid.UUID],
) -> list[MaterialProgress]:
    """Возвращает прогресс пользователя по набору материалов."""
    if not material_ids:
        return []
    result = await db.execute(
        select(MaterialProgress).where(
            MaterialProgress.user_id == user_id,
            MaterialProgress.material_id.in_(material_ids),
        )
    )
    return list(result.scalars().all())


async def create_progress(
    db: AsyncSession,
    *,
    material_id: uuid.UUID,
    user_id: uuid.UUID,
    status: str,
) -> MaterialProgress:
    """Создаёт запись прогресса по материалу."""
    progress = MaterialProgress(
        material_id=material_id,
        user_id=user_id,
        status=status,
    )
    db.add(progress)
    await db.flush()
    return progress
