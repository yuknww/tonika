"""Эндпоинты подготовки к служению и личных prefs песни."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, PrepareServiceDep, SongPrefsServiceDep, require_access
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.prepare import (
    PrepareRead,
    PrepareSongDetailRead,
    PrepareSongRead,
    PrepStatusUpdate,
    SectionNoteRead,
    SectionNoteUpsert,
    SongPrefsRead,
    SongPrefsUpdate,
    SongPrepContextRead,
)

router = APIRouter(tags=["prepare"])


@router.get(
    "/teams/{team_id}/events/{event_id}/prepare",
    response_model=PrepareRead,
)
async def get_event_prepare(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    user: CurrentUser,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: PrepareServiceDep,
) -> PrepareRead:
    """Агрегат подготовки к служению: прогресс по сет-листу."""
    return await service.get_prepare(
        team_id=team_id,
        event_id=event_id,
        membership=membership,
        user_id=user.id,
    )


@router.get(
    "/teams/{team_id}/events/{event_id}/prepare/songs/{song_id}",
    response_model=PrepareSongDetailRead,
)
async def get_prepare_song(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    song_id: uuid.UUID,
    user: CurrentUser,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: PrepareServiceDep,
) -> PrepareSongDetailRead:
    """Детали подготовки одной песни; отмечает первый визит."""
    return await service.get_song_detail(
        team_id=team_id,
        event_id=event_id,
        song_id=song_id,
        membership=membership,
        user_id=user.id,
    )


@router.put(
    "/teams/{team_id}/events/{event_id}/prepare/songs/{song_id}/status",
    response_model=PrepareSongRead,
)
async def set_prepare_song_status(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    song_id: uuid.UUID,
    body: PrepStatusUpdate,
    user: CurrentUser,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: PrepareServiceDep,
) -> PrepareSongRead:
    """Явно меняет статус подготовки песни («Разобрал»)."""
    return await service.set_song_status(
        team_id=team_id,
        event_id=event_id,
        song_id=song_id,
        membership=membership,
        user_id=user.id,
        status=body.status,
    )


@router.get(
    "/teams/{team_id}/songs/{song_id}/prep-context",
    response_model=SongPrepContextRead,
)
async def get_song_prep_context(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    user: CurrentUser,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: PrepareServiceDep,
) -> SongPrepContextRead:
    """Агрегат подготовки на экране песни: prefs, заметки, опционально активное служение."""
    return await service.get_song_prep_context(
        team_id=team_id,
        song_id=song_id,
        membership=membership,
        user_id=user.id,
    )


@router.put(
    "/teams/{team_id}/songs/{song_id}/prefs",
    response_model=SongPrefsRead,
)
async def update_song_prefs(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    body: SongPrefsUpdate,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: SongPrefsServiceDep,
) -> SongPrefsRead:
    """Обновляет персональный пресет вида текста песни."""
    return await service.update_prefs(
        team_id=team_id,
        song_id=song_id,
        membership=membership,
        prep_view_preset=body.prep_view_preset,
    )


@router.get(
    "/teams/{team_id}/songs/{song_id}/section-notes",
    response_model=list[SectionNoteRead],
)
async def list_section_notes(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: SongPrefsServiceDep,
) -> list[SectionNoteRead]:
    """Личные пометки участника к секциям ChordPro."""
    return await service.list_section_notes(
        team_id=team_id,
        song_id=song_id,
        membership=membership,
    )


@router.put(
    "/teams/{team_id}/songs/{song_id}/section-notes/{section_index}",
    response_model=SectionNoteRead | None,
)
async def upsert_section_note(
    team_id: uuid.UUID,
    song_id: uuid.UUID,
    section_index: int,
    body: SectionNoteUpsert,
    membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: SongPrefsServiceDep,
) -> SectionNoteRead | None:
    """Сохраняет или удаляет пометку к секции (`note=""` — удалить)."""
    return await service.upsert_section_note(
        team_id=team_id,
        song_id=song_id,
        membership=membership,
        section_index=section_index,
        section_title=body.section_title,
        note=body.note,
    )
