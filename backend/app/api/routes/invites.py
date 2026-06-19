"""Эндпоинты приглашений в команду."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import CurrentUser, InviteServiceDep, require_permission
from app.models.membership import Membership
from app.schemas.invite import (
    InviteCreate,
    InvitePreviewRead,
    InviteRead,
    InviteRoleBrief,
    InviteTeamBrief,
    MembershipRead,
)

router = APIRouter(tags=["invites"])


@router.post("/teams/{team_id}/invites", response_model=InviteRead, status_code=201)
async def create_invite(
    team_id: uuid.UUID,
    user: CurrentUser,
    _: Annotated[Membership, Depends(require_permission("member.invite"))],
    body: InviteCreate,
    service: InviteServiceDep,
) -> InviteRead:
    """Создаёт приглашение в команду."""
    invite = await service.create_invite(team_id=team_id, creator=user, payload=body)
    return InviteRead.model_validate(invite)


@router.get("/teams/{team_id}/invites", response_model=list[InviteRead])
async def list_invites(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("member.invite"))],
    service: InviteServiceDep,
) -> list[InviteRead]:
    """Возвращает список активных приглашений команды."""
    invites = await service.list_invites(team_id=team_id)
    return [InviteRead.model_validate(i) for i in invites]


@router.delete("/teams/{team_id}/invites/{invite_id}", status_code=204)
async def revoke_invite(
    team_id: uuid.UUID,
    invite_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("member.invite"))],
    service: InviteServiceDep,
) -> Response:
    """Отзывает приглашение."""
    await service.revoke(team_id=team_id, invite_id=invite_id)
    return Response(status_code=204)


@router.get("/invites/{token}", response_model=InvitePreviewRead)
async def preview_invite(
    token: str,
    service: InviteServiceDep,
) -> InvitePreviewRead:
    """Публичное превью приглашения по токену (без авторизации)."""
    data = await service.preview(token=token)
    return InvitePreviewRead(
        team=InviteTeamBrief(name=data.team.name, city=data.team.city),
        suggested_access_level=data.suggested_access_level,
        suggested_team_role=(
            InviteRoleBrief(id=data.suggested_role.id, name=data.suggested_role.name)
            if data.suggested_role
            else None
        ),
        invited_by=data.invited_by,
    )


@router.post("/invites/{token}/accept", response_model=MembershipRead)
async def accept_invite(
    token: str,
    user: CurrentUser,
    service: InviteServiceDep,
) -> MembershipRead:
    """Принимает приглашение и создаёт членство в команде."""
    membership = await service.accept(token=token, user=user)
    return MembershipRead.model_validate(membership)
