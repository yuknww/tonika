"""Репозиторий приглашений в команду."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.invite import Invite


async def get_by_token(db: AsyncSession, *, token: str) -> Invite | None:
    """Возвращает приглашение по токену."""
    result = await db.execute(select(Invite).where(Invite.token == token))
    return result.scalar_one_or_none()


async def get_by_id(db: AsyncSession, *, invite_id: uuid.UUID) -> Invite | None:
    """Возвращает приглашение по идентификатору."""
    result = await db.execute(select(Invite).where(Invite.id == invite_id))
    return result.scalar_one_or_none()


async def create(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    token: str,
    access_level: str,
    suggested_team_role_id: uuid.UUID | None,
    email: str | None,
    is_multi_use: bool,
    expires_at: datetime | None,
    created_by: uuid.UUID | None,
) -> Invite:
    """Создаёт приглашение в команду."""
    invite = Invite(
        team_id=team_id,
        token=token,
        access_level=access_level,
        suggested_team_role_id=suggested_team_role_id,
        email=email,
        is_multi_use=is_multi_use,
        expires_at=expires_at,
        created_by=created_by,
    )
    db.add(invite)
    await db.flush()
    return invite


async def list_active(db: AsyncSession, *, team_id: uuid.UUID) -> list[Invite]:
    """Возвращает приглашения команды, отсортированные по дате создания (новые первыми)."""
    result = await db.execute(
        select(Invite)
        .where(Invite.team_id == team_id)
        .order_by(Invite.created_at.desc())
    )
    return list(result.scalars().all())


async def delete(db: AsyncSession, *, invite: Invite) -> None:
    """Удаляет приглашение из сессии."""
    await db.delete(invite)
