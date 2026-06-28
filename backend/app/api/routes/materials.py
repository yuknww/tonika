"""Эндпоинты материалов песни, «моих разборов» и прогресса."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import (
    CurrentUser,
    MaterialServiceDep,
    require_access,
    require_permission,
)
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.material import (
    MaterialCreate,
    MaterialRead,
    MaterialUpdate,
    MaterialWithProgressRead,
    ProgressRead,
    ProgressUpdate,
)

router = APIRouter(tags=["materials"])


@router.post(
    "/teams/{team_id}/songs/{song_id}/materials",
    response_model=MaterialRead,
    status_code=201,
)
async def create_material(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: MaterialCreate,
    service: MaterialServiceDep,
) -> MaterialRead:
    """Добавляет материал/разбор к песне."""
    material = await service.create_material(
        team_id=team_id, song_id=song_id, creator_id=user.id, payload=body
    )
    return MaterialRead.model_validate(material)


@router.get(
    "/teams/{team_id}/songs/{song_id}/materials",
    response_model=list[MaterialRead],
)
async def list_materials(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: MaterialServiceDep,
) -> list[MaterialRead]:
    """Возвращает все материалы песни."""
    materials = await service.list_materials(team_id=team_id, song_id=song_id)
    return [MaterialRead.model_validate(m) for m in materials]


@router.get(
    "/teams/{team_id}/songs/{song_id}/materials/mine",
    response_model=list[MaterialWithProgressRead],
)
async def my_materials(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: MaterialServiceDep,
) -> list[MaterialWithProgressRead]:
    """Возвращает материалы песни, видимые пользователю, с его прогрессом."""
    rows = await service.my_materials(team_id=team_id, song_id=song_id, user_id=user.id)
    return [
        MaterialWithProgressRead(
            **MaterialRead.model_validate(row.material).model_dump(),
            progress=row.progress,
        )
        for row in rows
    ]


@router.delete(
    "/teams/{team_id}/songs/{song_id}/materials/{material_id}",
    status_code=204,
)
async def delete_material(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    material_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    service: MaterialServiceDep,
) -> Response:
    """Удаляет материал песни."""
    await service.delete_material(team_id=team_id, song_id=song_id, material_id=material_id)
    return Response(status_code=204)


@router.patch(
    "/teams/{team_id}/songs/{song_id}/materials/{material_id}",
    response_model=MaterialRead,
)
async def update_material(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    material_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: MaterialUpdate,
    service: MaterialServiceDep,
) -> MaterialRead:
    """Обновляет метаданные материала."""
    material = await service.update_material(
        team_id=team_id,
        song_id=song_id,
        material_id=material_id,
        payload=body,
    )
    return MaterialRead.model_validate(material)


@router.put(
    "/teams/{team_id}/songs/{song_id}/materials/{material_id}/progress",
    response_model=ProgressRead,
)
async def set_progress(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    material_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    body: ProgressUpdate,
    service: MaterialServiceDep,
) -> ProgressRead:
    """Обновляет личный статус прогресса по материалу."""
    progress = await service.set_progress(
        team_id=team_id,
        song_id=song_id,
        material_id=material_id,
        user_id=user.id,
        payload=body,
    )
    return ProgressRead.model_validate(progress)
