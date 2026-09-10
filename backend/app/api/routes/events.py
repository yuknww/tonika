"""Эндпоинты событий, серий и назначений участников."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import (
    AssignmentServiceDep,
    CurrentUser,
    EventServiceDep,
    require_access,
    require_permission,
)
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.event import (
    AssignmentCreate,
    AssignmentRead,
    AssignmentStatusUpdate,
    EventCreate,
    EventDetailRead,
    EventRead,
    EventUpdate,
    SeriesCreate,
)

router = APIRouter(tags=["events"])


@router.post("/teams/{team_id}/events", response_model=EventRead, status_code=201)
async def create_event(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("event.manage"))],
    body: EventCreate,
    service: EventServiceDep,
) -> EventRead:
    """Создаёт событие команды."""
    return await service.create_event(team_id=team_id, creator=user, payload=body)


@router.post("/teams/{team_id}/events/series", response_model=list[EventRead], status_code=201)
async def create_series(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("event.manage"))],
    body: SeriesCreate,
    service: EventServiceDep,
) -> list[EventRead]:
    """Генерирует серию повторяющихся событий."""
    return await service.create_series(team_id=team_id, creator=user, payload=body)


@router.get("/teams/{team_id}/events", response_model=list[EventRead])
async def list_events(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: EventServiceDep,
) -> list[EventRead]:
    """Возвращает события команды."""
    return await service.list_events(team_id=team_id)


@router.get("/teams/{team_id}/events/{event_id}", response_model=EventDetailRead)
async def get_event(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: EventServiceDep,
) -> EventDetailRead:
    """Возвращает событие с назначениями участников."""
    return await service.get_detail(team_id=team_id, event_id=event_id)


@router.patch("/teams/{team_id}/events/{event_id}", response_model=EventRead)
async def update_event(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("event.manage"))],
    body: EventUpdate,
    service: EventServiceDep,
) -> EventRead:
    """Частично обновляет событие."""
    return await service.update_event(team_id=team_id, event_id=event_id, payload=body)


@router.delete("/teams/{team_id}/events/{event_id}", status_code=204)
async def delete_event(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("event.manage"))],
    service: EventServiceDep,
) -> Response:
    """Удаляет событие."""
    await service.delete_event(team_id=team_id, event_id=event_id)
    return Response(status_code=204)


@router.post(
    "/teams/{team_id}/events/{event_id}/assignments",
    response_model=AssignmentRead,
    status_code=201,
)
async def create_assignment(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    body: AssignmentCreate,
    service: AssignmentServiceDep,
) -> AssignmentRead:
    """Назначает участника на событие с набором функций."""
    return await service.create_assignment(
        team_id=team_id, event_id=event_id, creator=user, payload=body
    )


@router.delete(
    "/teams/{team_id}/events/{event_id}/assignments/{assignment_id}",
    status_code=204,
)
async def delete_assignment(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    assignment_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: AssignmentServiceDep,
) -> Response:
    """Удаляет назначение участника."""
    await service.delete_assignment(team_id=team_id, event_id=event_id, assignment_id=assignment_id)
    return Response(status_code=204)


@router.patch(
    "/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
    response_model=AssignmentRead,
)
async def set_assignment_status(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    assignment_id: uuid.UUID,
    user: CurrentUser,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    body: AssignmentStatusUpdate,
    service: AssignmentServiceDep,
) -> AssignmentRead:
    """Меняет статус участия (сам участник или лидер за него)."""
    return await service.set_status(
        team_id=team_id,
        event_id=event_id,
        assignment_id=assignment_id,
        actor=user,
        actor_membership_access=membership.access_level,
        actor_membership_id=membership.id,
        payload=body,
    )
