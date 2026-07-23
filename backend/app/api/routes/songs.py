"""Эндпоинты песен, версий (ChordPro) и источников."""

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
    if body.source == "url":
        assert body.url is not None
        return await service.preview_from_url(team_id=team_id, url=str(body.url))
    if body.source == "text":
        assert body.raw_text is not None
        return await service.preview_from_text(team_id=team_id, raw_text=body.raw_text)
    assert body.s3_key is not None
    return await service.preview_from_file(
        team_id=team_id,
        s3_key=body.s3_key,
        ai_model=body.ai_model,
    )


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
    song = await service.confirm_import(
        team_id=team_id,
        creator_id=user.id,
        payload=body,
    )
    return SongRead.model_validate(song)


@router.post("/teams/{team_id}/songs", response_model=SongRead, status_code=201)
async def create_song(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongCreate,
    service: SongServiceDep,
) -> SongRead:
    """Создаёт песню в базе команды."""
    song = await service.create_song(team_id=team_id, creator_id=user.id, payload=body)
    return SongRead.model_validate(song)


@router.get("/teams/{team_id}/songs", response_model=list[SongRead])
async def list_songs(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: SongServiceDep,
    q: str | None = None,
) -> list[SongRead]:
    """Возвращает песни команды (опциональный поиск через `q`)."""
    songs = await service.list_songs(team_id=team_id, query=q)
    locked_ids = await service.locked_song_ids(team_id=team_id)
    last_sung = await service.last_sung_at_map(
        team_id=team_id,
        song_ids=[song.id for song in songs],
    )
    items: list[SongRead] = []
    for song in songs:
        read = SongRead.model_validate(song)
        read.locked = song.id in locked_ids
        read.last_sung_at = last_sung.get(song.id)
        items.append(read)
    return items


@router.get("/teams/{team_id}/songs/{song_id}", response_model=SongDetailRead)
async def get_song(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: SongServiceDep,
) -> SongDetailRead:
    """Возвращает песню с версиями и источниками."""
    detail = await service.get_detail(team_id=team_id, song_id=song_id)
    last_sung = await service.last_sung_at_map(team_id=team_id, song_ids=[song_id])
    base = SongRead.model_validate(detail.song)
    base.last_sung_at = last_sung.get(song_id)
    return SongDetailRead(
        **base.model_dump(),
        versions=[SongVersionRead.model_validate(v) for v in detail.versions],
        sources=[SongSourceRead.model_validate(s) for s in detail.sources],
    )


@router.patch("/teams/{team_id}/songs/{song_id}", response_model=SongRead)
async def update_song(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("song.edit"))],
    body: SongUpdate,
    service: SongServiceDep,
) -> SongRead:
    """Частично обновляет песню."""
    song = await service.update_song(team_id=team_id, song_id=song_id, payload=body)
    return SongRead.model_validate(song)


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
    version = await service.add_version(team_id=team_id, song_id=song_id, payload=body)
    return SongVersionRead.model_validate(version)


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
    source = await service.add_source(team_id=team_id, song_id=song_id, payload=body)
    return SongSourceRead.model_validate(source)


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
    source = await service.update_source(
        team_id=team_id,
        song_id=song_id,
        source_id=source_id,
        payload=body,
    )
    return SongSourceRead.model_validate(source)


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
    song = await service.copy_song(
        source_team_id=team_id,
        song_id=song_id,
        target_team_id=body.target_team_id,
        user_id=user.id,
        creator_id=user.id,
    )
    return SongRead.model_validate(song)
