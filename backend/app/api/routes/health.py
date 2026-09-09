"""Health-check эндпоинты (проверка живости и доступности БД).

Единственный роутер, который сам обращается к сессии: `SELECT 1` — это проверка
инфраструктуры, а не бизнес-операция, сервис для неё был бы лишним.
"""

from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import text

from app.api.deps import DbSession
from app.schemas.common import HealthDbRead, HealthRead

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthRead)
async def health() -> HealthRead:
    """Проверка живости приложения."""
    return HealthRead()


@router.get("/health/db", response_model=HealthDbRead)
async def health_db(db: DbSession) -> HealthDbRead:
    """Проверка доступности базы данных."""
    await db.execute(text("SELECT 1"))
    return HealthDbRead()
