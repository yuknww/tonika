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
    AdminPlatformStats,
    AdminTeamBrief,
    AdminUserList,
    AdminUserSummary,
)
from app.services.admin_service import AccountDetailData, AccountSummaryData, UserSummaryData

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


def _user_summary_read(data: UserSummaryData) -> AdminUserSummary:
    return AdminUserSummary(
        user_id=data.user_id,
        display_name=data.display_name,
        avatar_url=data.avatar_url,
        membership_count=data.membership_count,
        created_at=data.created_at,
    )


@router.get("/stats", response_model=AdminPlatformStats)
async def get_platform_stats(
    _: PlatformAdminUser,
    service: AdminServiceDep,
) -> AdminPlatformStats:
    """Сводка платформы: пользователи, команды, песни, служения."""
    stats = await service.get_platform_stats()
    return AdminPlatformStats(
        users_total=stats.users_total,
        teams_total=stats.teams_total,
        songs_total=stats.songs_total,
        events_total=stats.events_total,
    )


@router.get("/users", response_model=AdminUserList)
async def list_users(
    _: PlatformAdminUser,
    service: AdminServiceDep,
    search: str | None = Query(default=None, max_length=120),
) -> AdminUserList:
    """Список зарегистрированных пользователей (без демо-гостей) для admin-панели."""
    items = await service.list_users(search=search)
    summaries = [_user_summary_read(item) for item in items]
    return AdminUserList(items=summaries, total=len(summaries))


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
