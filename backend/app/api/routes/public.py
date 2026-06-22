"""Публичные эндпоинты без авторизации."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import SetlistServiceDep
from app.schemas.setlist import PublicSetlistRead

router = APIRouter(tags=["public"])


@router.get("/public/setlists/{public_token}", response_model=PublicSetlistRead)
async def get_public_setlist(
    public_token: str,
    service: SetlistServiceDep,
) -> PublicSetlistRead:
    """Возвращает опубликованный сет-лист по публичному токену (гостевой просмотр)."""
    return await service.get_public(public_token=public_token)
