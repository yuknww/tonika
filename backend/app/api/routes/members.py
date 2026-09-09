"""Эндпоинты участников команды: список, функции, удаление, уровень доступа, владение."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import (
    MemberAccessServiceDep,
    TeamMemberServiceDep,
    require_access,
    require_permission,
)
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.member import (
    MemberAccessUpdate,
    MemberRead,
    MemberRolesUpdate,
    TransferOwnershipRequest,
)

router = APIRouter(tags=["members"])


@router.get("/teams/{team_id}/members", response_model=list[MemberRead])
async def list_members(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: TeamMemberServiceDep,
) -> list[MemberRead]:
    """Список участников команды с функциями и last_served_at."""
    return await service.list_members(team_id=team_id)


@router.get("/teams/{team_id}/members/{membership_id}", response_model=MemberRead)
async def get_member(
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: TeamMemberServiceDep,
) -> MemberRead:
    """Детали участника команды."""
    return await service.get_member(team_id=team_id, membership_id=membership_id)


@router.patch(
    "/teams/{team_id}/members/{membership_id}",
    response_model=MemberRead,
)
async def update_member_roles(
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    body: MemberRolesUpdate,
    actor: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: TeamMemberServiceDep,
) -> MemberRead:
    """Заменяет функции участника (self-service или leader+)."""
    return await service.update_member_roles(
        team_id=team_id,
        membership_id=membership_id,
        body=body,
        actor=actor,
    )


@router.delete("/teams/{team_id}/members/{membership_id}", status_code=204)
async def remove_member(
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    actor: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: TeamMemberServiceDep,
) -> Response:
    """Удаляет участника из команды (self-leave или leader+/owner)."""
    await service.remove_member(team_id=team_id, membership_id=membership_id, actor=actor)
    return Response(status_code=204)


@router.patch(
    "/teams/{team_id}/members/{membership_id}/access",
    response_model=MemberRead,
)
async def update_member_access(
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    body: MemberAccessUpdate,
    actor: Annotated[Membership, Depends(require_permission("member.set_access"))],
    service: MemberAccessServiceDep,
) -> MemberRead:
    """Меняет access_level участника (owner)."""
    return await service.update_member_access(
        team_id=team_id,
        membership_id=membership_id,
        new_level=AccessLevel(body.access_level),
        actor=actor,
    )


@router.post(
    "/teams/{team_id}/transfer-ownership",
    response_model=MemberRead,
)
async def transfer_ownership(
    team_id: uuid.UUID,
    body: TransferOwnershipRequest,
    actor: Annotated[Membership, Depends(require_permission("member.set_access"))],
    service: MemberAccessServiceDep,
) -> MemberRead:
    """Передаёт владение командой другому участнику."""
    return await service.transfer_ownership(
        team_id=team_id,
        target_membership_id=body.membership_id,
        actor=actor,
    )
