"""Эндпоинты admin-панели платформенного админа (`/admin/*`).

Доступ — только через `PlatformAdminUser` (см. `core/admin.py`), не через `access_level`.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query

from app.api.deps import AdminServiceDep, PlatformAdminUser
from app.schemas.admin import (
    AdminAccountDetail,
    AdminAccountList,
    AdminAccountSummary,
    AdminGrantPlanRequest,
    AdminTeamBrief,
)
from app.services.admin_service import AccountDetailData, AccountSummaryData

router = APIRouter(prefix="/admin", tags=["admin"])


def _summary_read(data: AccountSummaryData) -> AdminAccountSummary:
    return AdminAccountSummary(
        owner_user_id=data.owner_user_id,
        display_name=data.display_name,
        avatar_url=data.avatar_url,
        plan=data.plan,
        status=data.status,
        valid_until=data.valid_until,
        team_count=data.team_count,
        team_names=data.team_names,
    )


def _detail_read(data: AccountDetailData) -> AdminAccountDetail:
    return AdminAccountDetail(
        **_summary_read(data).model_dump(),
        teams=[AdminTeamBrief(team_id=team_id, name=name) for team_id, name in data.teams],
    )


@router.get("/accounts", response_model=AdminAccountList)
async def list_accounts(
    _: PlatformAdminUser,
    service: AdminServiceDep,
    search: str | None = Query(default=None, max_length=120),
) -> AdminAccountList:
    """Список аккаунтов (владельцев команд) с текущим тарифом — для admin-панели."""
    items = await service.list_accounts(search=search)
    return AdminAccountList(items=[_summary_read(item) for item in items], total=len(items))


@router.get("/accounts/{owner_user_id}", response_model=AdminAccountDetail)
async def get_account(
    owner_user_id: uuid.UUID,
    _: PlatformAdminUser,
    service: AdminServiceDep,
) -> AdminAccountDetail:
    """Детали аккаунта: подписка и полный список команд владельца."""
    data = await service.get_account(owner_user_id=owner_user_id)
    return _detail_read(data)


@router.patch("/accounts/{owner_user_id}/plan", response_model=AdminAccountDetail)
async def grant_plan(
    owner_user_id: uuid.UUID,
    body: AdminGrantPlanRequest,
    admin: PlatformAdminUser,
    service: AdminServiceDep,
) -> AdminAccountDetail:
    """Выдаёт владельцу аккаунта тариф на срок (или без срока, если `days` не указан)."""
    data = await service.grant_plan(
        owner_user_id=owner_user_id,
        plan=body.plan,
        days=body.days,
        granted_by=admin.id,
    )
    return _detail_read(data)
