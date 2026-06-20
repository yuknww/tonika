"""Эндпоинты управления командами."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, TeamServiceDep, require_access
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.team import TeamCreate, TeamRead, TeamRoleRead, TeamSummary, UsageRead

router = APIRouter(tags=["teams"])


@router.post("/teams", response_model=TeamRead, status_code=201)
async def create_team(
    user: CurrentUser,
    body: TeamCreate,
    service: TeamServiceDep,
) -> TeamRead:
    """Создаёт новую команду с текущим пользователем как владельцем."""
    team = await service.create_team(owner=user, payload=body)
    return TeamRead.model_validate(team)


@router.get("/teams", response_model=list[TeamSummary])
async def list_teams(
    user: CurrentUser,
    service: TeamServiceDep,
) -> list[TeamSummary]:
    """Возвращает список команд текущего пользователя."""
    rows = await service.list_teams(user=user)
    return [TeamSummary(id=t.id, name=t.name, city=t.city, access_level=al) for t, al in rows]


@router.get("/teams/{team_id}", response_model=TeamRead)
async def get_team(
    team_id: uuid.UUID,
    _membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: TeamServiceDep,
) -> TeamRead:
    """Возвращает данные команды по идентификатору."""
    team = await service.get_team(team_id=team_id)
    return TeamRead.model_validate(team)


@router.get("/teams/{team_id}/roles", response_model=list[TeamRoleRead])
async def list_roles(
    team_id: uuid.UUID,
    _membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: TeamServiceDep,
) -> list[TeamRoleRead]:
    """Возвращает функции команды (team_role) для назначений и фильтров."""
    roles = await service.list_roles(team_id=team_id)
    return [TeamRoleRead.model_validate(r) for r in roles]


@router.get("/teams/{team_id}/usage", response_model=UsageRead)
async def get_usage(
    team_id: uuid.UUID,
    _membership: Annotated[Membership, Depends(require_access(AccessLevel.MEMBER))],
    service: TeamServiceDep,
) -> UsageRead:
    """Возвращает счётчики использования и лимиты тарифного плана."""
    usage = await service.get_usage(team_id=team_id)
    return UsageRead.model_validate(usage)
