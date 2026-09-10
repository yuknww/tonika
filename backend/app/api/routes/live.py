"""Эндпоинт live mode: самодостаточный payload для офлайн-кэша."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, LiveServiceDep, require_access
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.live import LiveResponse

router = APIRouter(tags=["live"])


@router.get("/teams/{team_id}/events/{event_id}/live", response_model=LiveResponse)
async def get_live(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: LiveServiceDep,
) -> LiveResponse:
    """Возвращает самодостаточные данные live mode (для кэша service worker)."""
    return await service.get_live(team_id=team_id, event_id=event_id, user_id=user.id)
