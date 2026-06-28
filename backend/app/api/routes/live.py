"""Эндпоинт live mode: самодостаточный payload для офлайн-кэша."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, LiveServiceDep, require_access
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.live import LiveResponse, LiveRoleHint, LiveSectionNote, LiveSong

router = APIRouter(tags=["live"])


@router.get("/teams/{team_id}/events/{event_id}/live", response_model=LiveResponse)
async def get_live(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: LiveServiceDep,
) -> LiveResponse:
    """Возвращает самодостаточные данные live mode (для кэша service worker)."""
    data = await service.get_live(team_id=team_id, event_id=event_id, user_id=user.id)
    return LiveResponse(
        event_id=data.event.id,
        title=data.event.title,
        service_datetime=data.event.service_datetime,
        setlist_notes=data.setlist_notes,
        my_role_ids=data.my_role_ids,
        songs=[
            LiveSong(
                setlist_item_id=s.item.id,
                song_id=s.song.id,
                position=s.item.position,
                title=s.song.title,
                artist=s.song.artist,
                key=s.item.key or s.song.default_key,
                bpm=s.item.bpm or s.song.bpm,
                transition=s.item.transition,
                item_notes=s.item.notes,
                content=s.content,
                hints=[
                    LiveRoleHint(team_role_id=h.team_role_id, title=h.title, note=h.note)
                    for h in s.hints
                ],
                prep_view_preset=s.prep_view_preset,
                section_notes=[LiveSectionNote.model_validate(n) for n in s.section_notes],
            )
            for s in data.songs
        ],
    )
