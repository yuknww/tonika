"""Эндпоинты состава служения: ожидаемые функции, покрытие (явка), кандидаты на замену."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import EventCompositionServiceDep, require_permission
from app.models.membership import Membership
from app.schemas.event_composition import (
    CoverageRead,
    EventCompositionRead,
    EventCompositionUpdate,
    SubstituteRead,
)

router = APIRouter(tags=["event-composition"])


@router.get("/teams/{team_id}/events/{event_id}/coverage", response_model=CoverageRead)
async def event_coverage(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: EventCompositionServiceDep,
) -> CoverageRead:
    """Сводка явки события: статусы, незакрытые функции, кто не ответил."""
    return await service.coverage(team_id=team_id, event_id=event_id)


@router.get(
    "/teams/{team_id}/events/{event_id}/composition",
    response_model=EventCompositionRead,
)
async def event_composition(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: EventCompositionServiceDep,
) -> EventCompositionRead:
    """Состав служения: дефолтный каталог или кастомный оверрайд."""
    return await service.get_composition(team_id=team_id, event_id=event_id)


@router.put(
    "/teams/{team_id}/events/{event_id}/composition",
    response_model=EventCompositionRead,
)
async def update_event_composition(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    body: EventCompositionUpdate,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: EventCompositionServiceDep,
) -> EventCompositionRead:
    """Заменяет кастомный состав служения. Пустой список — сброс к дефолту."""
    return await service.update_composition(team_id=team_id, event_id=event_id, body=body)


@router.get(
    "/teams/{team_id}/events/{event_id}/substitutes",
    response_model=list[SubstituteRead],
)
async def event_substitutes(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: EventCompositionServiceDep,
    team_role_id: uuid.UUID | None = None,
) -> list[SubstituteRead]:
    """Кандидаты на замену (свободны и давно не служили)."""
    return await service.substitutes(team_id=team_id, event_id=event_id, team_role_id=team_role_id)
