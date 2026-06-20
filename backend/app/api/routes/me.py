"""Эндпоинты личного кросс-командного пространства участника (`/me/*`)."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import CurrentUser, MeServiceDep
from app.schemas.me import MeHomeRead

router = APIRouter(tags=["me"])


@router.get("/me/home", response_model=MeHomeRead)
async def me_home(
    user: CurrentUser,
    service: MeServiceDep,
) -> MeHomeRead:
    """Личная Главная участника: кросс-командный агрегат по всем его командам.

    Собирает ближайшее служение, ожидающие ответа назначения, «мою неделю» и
    материалы «что разобрать» — каждая карточка помечена своей командой.
    """
    return await service.home(user_id=user.id)
