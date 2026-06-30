"""Эндпоинты экрана лидера: участники, явка, замены, главный экран."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import (
    DbSession,
    LeaderServiceDep,
    MemberAccessServiceDep,
    RealtimePublisherDep,
    require_access,
    require_permission,
)
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.realtime.builders import (
    membership_removed_event,
    membership_roles_changed_event,
)
from app.repositories import team_repo
from app.schemas.leader import (
    CoverageRead,
    EventCompositionRead,
    EventCompositionUpdate,
    LeaderHomeRead,
    MemberAccessUpdate,
    MemberRead,
    MemberRolesUpdate,
    SubstituteRead,
    TransferOwnershipRequest,
)

router = APIRouter(tags=["leader"])


@router.get("/teams/{team_id}/members", response_model=list[MemberRead])
async def list_members(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: LeaderServiceDep,
) -> list[MemberRead]:
    """Список участников команды с функциями и last_served_at."""
    return await service.list_members(team_id=team_id)


@router.get("/teams/{team_id}/members/{membership_id}", response_model=MemberRead)
async def get_member(
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: LeaderServiceDep,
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
    service: LeaderServiceDep,
    realtime: RealtimePublisherDep,
    db: DbSession,
) -> MemberRead:
    """Заменяет функции участника (self-service или leader+)."""
    result = await service.update_member_roles(
        team_id=team_id,
        membership_id=membership_id,
        body=body,
        actor=actor,
    )
    team = await team_repo.get_by_id(db, team_id=team_id)
    rt_event = membership_roles_changed_event(
        team_id=team_id,
        membership_id=membership_id,
        user_id=result.user_id,
        team_name=team.name if team else "Команда",
        actor_user_id=actor.user_id if actor.user_id != result.user_id else None,
    )
    await realtime.publish_to_user(result.user_id, rt_event)
    if actor.user_id != result.user_id:
        await realtime.publish_to_team(
            team_id,
            rt_event,
            exclude_user_id=actor.user_id,
        )
    return result


@router.delete("/teams/{team_id}/members/{membership_id}", status_code=204)
async def remove_member(
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    actor: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: LeaderServiceDep,
    realtime: RealtimePublisherDep,
    db: DbSession,
) -> Response:
    """Удаляет участника из команды (self-leave или leader+/owner)."""
    member_before = await service.get_member(team_id=team_id, membership_id=membership_id)
    await service.remove_member(
        team_id=team_id,
        membership_id=membership_id,
        actor=actor,
    )
    team = await team_repo.get_by_id(db, team_id=team_id)
    rt_event = membership_removed_event(
        team_id=team_id,
        membership_id=membership_id,
        user_id=member_before.user_id,
        member_name=member_before.display_name,
        team_name=team.name if team else "Команда",
        actor_user_id=actor.user_id if actor.user_id != member_before.user_id else None,
    )
    await realtime.publish_to_user(member_before.user_id, rt_event)
    await realtime.publish_to_team(
        team_id,
        rt_event,
        exclude_user_id=actor.user_id,
    )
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


@router.get("/teams/{team_id}/events/{event_id}/coverage", response_model=CoverageRead)
async def event_coverage(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: LeaderServiceDep,
) -> CoverageRead:
    """Сводка явки события: статусы, незакрытые функции, кто не ответил."""
    return await service.coverage(team_id=team_id, event_id=event_id)


@router.get(
    "/teams/{team_id}/events/{event_id}/composition",
    response_model=EventCompositionRead,
)
async def event_composition(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: LeaderServiceDep,
) -> EventCompositionRead:
    """Состав служения: дефолтный каталог или кастомный оверрайд."""
    return await service.get_composition(team_id=team_id, event_id=event_id)


@router.put(
    "/teams/{team_id}/events/{event_id}/composition",
    response_model=EventCompositionRead,
)
async def update_event_composition(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    body: EventCompositionUpdate,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: LeaderServiceDep,
) -> EventCompositionRead:
    """Заменяет кастомный состав служения. Пустой список — сброс к дефолту."""
    return await service.update_composition(team_id=team_id, event_id=event_id, body=body)


@router.get(
    "/teams/{team_id}/events/{event_id}/substitutes",
    response_model=list[SubstituteRead],
)
async def event_substitutes(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: LeaderServiceDep,
    team_role_id: uuid.UUID | None = None,
) -> list[SubstituteRead]:
    """Кандидаты на замену (свободны и давно не служили)."""
    return await service.substitutes(team_id=team_id, event_id=event_id, team_role_id=team_role_id)


@router.get("/teams/{team_id}/leader-home", response_model=LeaderHomeRead)
async def leader_home(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_permission("assignment.manage"))],
    service: LeaderServiceDep,
) -> LeaderHomeRead:
    """Главный экран лидера: ближайшее событие и сводка явки."""
    return await service.leader_home(team_id=team_id)
