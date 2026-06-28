"""Репозиторий метаданных файлов."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.file import File


async def create_file(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    s3_key: str,
    original_name: str,
    content_type: str,
    size_bytes: int,
    created_by: uuid.UUID,
) -> File:
    """Регистрирует метаданные файла."""
    file = File(
        team_id=team_id,
        s3_key=s3_key,
        original_name=original_name,
        content_type=content_type,
        size_bytes=size_bytes,
        created_by=created_by,
    )
    db.add(file)
    await db.flush()
    return file


async def get_by_id(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    file_id: uuid.UUID,
) -> File | None:
    """Возвращает файл команды по идентификатору."""
    result = await db.execute(select(File).where(File.team_id == team_id, File.id == file_id))
    return result.scalar_one_or_none()


async def get_by_s3_key(db: AsyncSession, *, s3_key: str) -> File | None:
    """Возвращает файл по ключу объекта в S3."""
    result = await db.execute(select(File).where(File.s3_key == s3_key))
    return result.scalar_one_or_none()


async def get_by_id_global(db: AsyncSession, *, file_id: uuid.UUID) -> File | None:
    """Возвращает файл по идентификатору без проверки команды."""
    result = await db.execute(select(File).where(File.id == file_id))
    return result.scalar_one_or_none()
