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
from app.services.setlist_service import SetlistDetail

router = APIRouter(tags=["setlists"])


def _setlist_to_schema(detail: SetlistDetail) -> SetlistRead:
    """Собирает схему сет-листа с упорядоченными позициями."""
    s = detail.setlist
    return SetlistRead(
        id=s.id,
        event_id=s.event_id,
        notes=s.notes,
        is_published=s.is_published,
        public_token=s.public_token,
        updated_at=s.updated_at,
        items=[SetlistItemRead.model_validate(i) for i in detail.items],
    )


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
    detail = await service.get_or_create(team_id=team_id, event_id=event_id)
    return _setlist_to_schema(detail)


@router.get("/teams/{team_id}/events/{event_id}/setlist", response_model=SetlistRead)
async def get_setlist(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.view"))],
    service: SetlistServiceDep,
) -> SetlistRead:
    """Возвращает сет-лист события с позициями."""
    detail = await service.get_detail(team_id=team_id, event_id=event_id)
    return _setlist_to_schema(detail)


@router.patch("/teams/{team_id}/events/{event_id}/setlist", response_model=SetlistRead)
async def update_setlist(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("setlist.manage"))],
    body: SetlistUpdate,
    service: SetlistServiceDep,
) -> SetlistRead:
    """Обновляет метаданные сет-листа (заметки, публикация)."""
    detail = await service.update_setlist(team_id=team_id, event_id=event_id, payload=body)
    return _setlist_to_schema(detail)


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
    item = await service.add_item(team_id=team_id, event_id=event_id, payload=body)
    return SetlistItemRead.model_validate(item)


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
    item = await service.update_item(
        team_id=team_id, event_id=event_id, item_id=item_id, payload=body
    )
    return SetlistItemRead.model_validate(item)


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
    detail = await service.move_item(
        team_id=team_id, event_id=event_id, item_id=item_id, direction=body.direction
    )
    return _setlist_to_schema(detail)
