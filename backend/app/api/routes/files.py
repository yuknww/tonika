"""Эндпоинты регистрации метаданных файлов и presigned URL."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, FileServiceDep, require_permission
from app.models.membership import Membership
from app.schemas.file import (
    FileDownloadRead,
    FileRead,
    FileRegister,
    FileUploadUrlCreate,
    FileUploadUrlRead,
)

router = APIRouter(tags=["files"])


@router.post(
    "/teams/{team_id}/files/upload-url",
    response_model=FileUploadUrlRead,
)
async def create_upload_url(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: FileUploadUrlCreate,
    service: FileServiceDep,
) -> FileUploadUrlRead:
    """Выдаёт presigned URL для загрузки файла в S3."""
    return await service.create_upload_url(team_id=team_id, payload=body)


@router.post("/teams/{team_id}/files", response_model=FileRead, status_code=201)
async def register_file(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: FileRegister,
    service: FileServiceDep,
) -> FileRead:
    """Регистрирует метаданные загруженного в S3 файла."""
    return await service.register(team_id=team_id, creator_id=user.id, payload=body)


@router.get("/files/{file_id}", response_model=FileDownloadRead)
async def download_file(
    file_id: uuid.UUID,
    user: CurrentUser,
    service: FileServiceDep,
) -> FileDownloadRead:
    """Возвращает presigned URL для скачивания или открытия файла."""
    return await service.get_download_url(file_id=file_id, user_id=user.id)
