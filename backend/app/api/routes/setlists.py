"""Эндпоинты сет-листа события и его позиций."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import SetlistServiceDep, require_permission
from app.models.membership import Membership
from app.schemas.setlist import (
    ItemMove,
    SetlistItemCreate,
    SetlistItemRead,
    SetlistItemUpdate,
    SetlistRead,
    SetlistUpdate,
)

router = APIRouter(tags=["setlists"])


@router.post(
    "/teams/{team_id}/events/{event_id}/setlist",
    response_model=SetlistRead,
    status_code=201,
)
async def get_or_create_setlist(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.manage"))],
    service: SetlistServiceDep,
) -> SetlistRead:
    """Возвращает сет-лист события, создавая его при отсутствии."""
    return await service.get_or_create(team_id=team_id, event_id=event_id)


@router.get("/teams/{team_id}/events/{event_id}/setlist", response_model=SetlistRead)
async def get_setlist(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.view"))],
    service: SetlistServiceDep,
) -> SetlistRead:
    """Возвращает сет-лист события с позициями."""
    return await service.get_detail(team_id=team_id, event_id=event_id)


@router.patch("/teams/{team_id}/events/{event_id}/setlist", response_model=SetlistRead)
async def update_setlist(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.manage"))],
    body: SetlistUpdate,
    service: SetlistServiceDep,
) -> SetlistRead:
    """Обновляет метаданные сет-листа (заметки, публикация)."""
    return await service.update_setlist(team_id=team_id, event_id=event_id, payload=body)


@router.post(
    "/teams/{team_id}/events/{event_id}/setlist/items",
    response_model=SetlistItemRead,
    status_code=201,
)
async def add_item(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.manage"))],
    body: SetlistItemCreate,
    service: SetlistServiceDep,
) -> SetlistItemRead:
    """Добавляет песню в конец сет-листа."""
    return await service.add_item(team_id=team_id, event_id=event_id, payload=body)


@router.patch(
    "/teams/{team_id}/events/{event_id}/setlist/items/{item_id}",
    response_model=SetlistItemRead,
)
async def update_item(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    item_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.manage"))],
    body: SetlistItemUpdate,
    service: SetlistServiceDep,
) -> SetlistItemRead:
    """Частично обновляет позицию сет-листа."""
    return await service.update_item(
        team_id=team_id, event_id=event_id, item_id=item_id, payload=body
    )


@router.delete(
    "/teams/{team_id}/events/{event_id}/setlist/items/{item_id}",
    status_code=204,
)
async def delete_item(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    item_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.manage"))],
    service: SetlistServiceDep,
) -> Response:
    """Удаляет позицию сет-листа."""
    await service.delete_item(team_id=team_id, event_id=event_id, item_id=item_id)
    return Response(status_code=204)


@router.post(
    "/teams/{team_id}/events/{event_id}/setlist/items/{item_id}/move",
    response_model=SetlistRead,
)
async def move_item(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    item_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.manage"))],
    body: ItemMove,
    service: SetlistServiceDep,
) -> SetlistRead:
    """Перемещает позицию вверх/вниз (MVP — без drag&drop)."""
    return await service.move_item(
        team_id=team_id, event_id=event_id, item_id=item_id, direction=body.direction
    )
