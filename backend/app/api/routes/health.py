"""Health-check эндпоинты (проверка живости и доступности БД)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db

router = APIRouter(tags=["health"])

DbSession = Annotated[AsyncSession, Depends(get_db)]


@router.get("/health")
async def health() -> dict[str, str]:
    """Проверка живости приложения."""
    return {"status": "ok"}


@router.get("/health/db")
async def health_db(db: DbSession) -> dict[str, str]:
    """Проверка доступности базы данных."""
    await db.execute(text("SELECT 1"))
    return {"status": "ok", "db": "ok"}
