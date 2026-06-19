"""Эндпоинты регистрации метаданных файлов."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, FileServiceDep, require_permission
from app.models.membership import Membership
from app.schemas.file import FileRead, FileRegister

router = APIRouter(tags=["files"])


@router.post("/teams/{team_id}/files", response_model=FileRead, status_code=201)
async def register_file(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: FileRegister,
    service: FileServiceDep,
) -> FileRead:
    """Регистрирует метаданные загруженного в S3 файла."""
    file = await service.register(team_id=team_id, creator_id=user.id, payload=body)
    return FileRead.model_validate(file)
