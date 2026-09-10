"""Эндпоинты песен, версий (ChordPro), источников и импорта."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import (
    CurrentUser,
    SongImportServiceDep,
    SongServiceDep,
    require_access,
    require_permission,
)
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.song import (
    SongCopyCreate,
    SongCreate,
    SongDetailRead,
    SongRead,
    SongSourceCreate,
    SongSourceRead,
    SongSourceUpdate,
    SongUpdate,
    SongVersionCreate,
    SongVersionRead,
)
from app.schemas.song_import import (
    SongImportConfirmRequest,
    SongImportPreviewRead,
    SongImportPreviewRequest,
    SongImportUploadUrlCreate,
    SongImportUploadUrlRead,
)

router = APIRouter(tags=["songs"])


@router.post(
    "/teams/{team_id}/songs/import/upload-url",
    response_model=SongImportUploadUrlRead,
)
async def create_song_import_upload_url(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongImportUploadUrlCreate,
    service: SongImportServiceDep,
) -> SongImportUploadUrlRead:
    """Presigned URL для временного файла импорта (PDF, DOCX, фото)."""
    return await service.create_import_upload_url(team_id=team_id, payload=body)


@router.post(
    "/teams/{team_id}/songs/import/preview",
    response_model=SongImportPreviewRead,
)
async def preview_song_import(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongImportPreviewRequest,
    service: SongImportServiceDep,
) -> SongImportPreviewRead:
    """Предпросмотр импорта песни по ссылке, тексту или файлу."""
    return await service.preview(team_id=team_id, payload=body)


@router.post(
    "/teams/{team_id}/songs/import",
    response_model=SongRead,
    status_code=201,
)
async def confirm_song_import(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongImportConfirmRequest,
    service: SongImportServiceDep,
) -> SongRead:
    """Сохраняет импортированную песню в базу команды."""
    return await service.confirm_import(team_id=team_id, creator_id=user.id, payload=body)


@router.post("/teams/{team_id}/songs", response_model=SongRead, status_code=201)
async def create_song(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongCreate,
    service: SongServiceDep,
) -> SongRead:
    """Создаёт песню в базе команды."""
    return await service.create_song(team_id=team_id, creator_id=user.id, payload=body)


@router.get("/teams/{team_id}/songs", response_model=list[SongRead])
async def list_songs(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: SongServiceDep,
    q: str | None = None,
) -> list[SongRead]:
    """Возвращает песни команды (опциональный поиск через `q`)."""
    return await service.list_songs(team_id=team_id, query=q)


@router.get("/teams/{team_id}/songs/{song_id}", response_model=SongDetailRead)
async def get_song(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: SongServiceDep,
) -> SongDetailRead:
    """Возвращает песню с версиями и источниками."""
    return await service.get_detail(team_id=team_id, song_id=song_id)


@router.patch("/teams/{team_id}/songs/{song_id}", response_model=SongRead)
async def update_song(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongUpdate,
    service: SongServiceDep,
) -> SongRead:
    """Частично обновляет песню."""
    return await service.update_song(team_id=team_id, song_id=song_id, payload=body)


@router.delete("/teams/{team_id}/songs/{song_id}", status_code=204)
async def delete_song(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    service: SongServiceDep,
) -> Response:
    """Удаляет песню команды."""
    await service.delete_song(team_id=team_id, song_id=song_id)
    return Response(status_code=204)


@router.post(
    "/teams/{team_id}/songs/{song_id}/versions",
    response_model=SongVersionRead,
    status_code=201,
)
async def add_version(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongVersionCreate,
    service: SongServiceDep,
) -> SongVersionRead:
    """Добавляет версию текста с аккордами (ChordPro)."""
    return await service.add_version(team_id=team_id, song_id=song_id, payload=body)


@router.post(
    "/teams/{team_id}/songs/{song_id}/sources",
    response_model=SongSourceRead,
    status_code=201,
)
async def add_source(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongSourceCreate,
    service: SongServiceDep,
) -> SongSourceRead:
    """Добавляет источник/оригинал песни."""
    return await service.add_source(team_id=team_id, song_id=song_id, payload=body)


@router.patch(
    "/teams/{team_id}/songs/{song_id}/sources/{source_id}",
    response_model=SongSourceRead,
)
async def update_source(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    source_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongSourceUpdate,
    service: SongServiceDep,
) -> SongSourceRead:
    """Частично обновляет источник/оригинал песни."""
    return await service.update_source(
        team_id=team_id,
        song_id=song_id,
        source_id=source_id,
        payload=body,
    )


@router.delete(
    "/teams/{team_id}/songs/{song_id}/sources/{source_id}",
    status_code=204,
)
async def delete_source(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    source_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    service: SongServiceDep,
) -> Response:
    """Удаляет источник/оригинал песни."""
    await service.delete_source(team_id=team_id, song_id=song_id, source_id=source_id)
    return Response(status_code=204)


@router.post(
    "/teams/{team_id}/songs/{song_id}/copy",
    response_model=SongRead,
    status_code=201,
)
async def copy_song(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    body: SongCopyCreate,
    service: SongServiceDep,
) -> SongRead:
    """Копирует песню в другую команду пользователя (версии и источники)."""
    return await service.copy_song(
        source_team_id=team_id,
        song_id=song_id,
        target_team_id=body.target_team_id,
        user_id=user.id,
        creator_id=user.id,
    )
