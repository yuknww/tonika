"""Очистка устаревших демо-данных (гостей и их команд).

Запускается планировщиком воркера, когда включён `DEMO_ENABLED`. Удаляет демо-
пользователей старше TTL вместе с их персональными командами (каскадом). Реальные
и seed-пользователи (`is_demo = false`) не затрагиваются.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.event import EventAssignmentRole
from app.models.setlist import SetlistItem
from app.models.song import Song
from app.models.team import Team, TeamRole
from app.models.user import User

logger = logging.getLogger(__name__)


async def cleanup_expired(db: AsyncSession, *, ttl_hours: int) -> int:
    """Удаляет демо-гостей и их команды старше `ttl_hours`. Возвращает число удалённых.

    Порядок как в seed-очистке: сначала снимаем RESTRICT-зависимости
    (`event_assignment_roles.team_role_id`, `setlist_items.song_id`), затем удаляем
    команды (каскад уносит роли/события/песни/членства), затем самих демо-пользователей.
    """
    cutoff = datetime.now(UTC) - timedelta(hours=ttl_hours)

    rows = await db.execute(select(User.id).where(User.is_demo.is_(True), User.created_at < cutoff))
    user_ids = list(rows.scalars().all())
    if not user_ids:
        return 0

    team_ids = select(Team.id).where(Team.owner_user_id.in_(user_ids))
    team_role_ids = select(TeamRole.id).where(TeamRole.team_id.in_(team_ids))
    song_ids = select(Song.id).where(Song.team_id.in_(team_ids))

    await db.execute(
        delete(EventAssignmentRole).where(EventAssignmentRole.team_role_id.in_(team_role_ids))
    )
    await db.execute(delete(SetlistItem).where(SetlistItem.song_id.in_(song_ids)))
    await db.execute(delete(Team).where(Team.id.in_(team_ids)))
    await db.execute(delete(User).where(User.id.in_(user_ids)))
    await db.commit()

    logger.info("Очистка демо-данных", extra={"deleted_users": len(user_ids)})
    return len(user_ids)
