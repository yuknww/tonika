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
    AdminGrantPlanRequest,
    AdminPlatformStats,
    AdminUserList,
)

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats", response_model=AdminPlatformStats)
async def get_platform_stats(
    _: PlatformAdminUser,
    service: AdminServiceDep,
) -> AdminPlatformStats:
    """Сводка платформы: пользователи, команды, песни, служения."""
    return await service.get_platform_stats()


@router.get("/users", response_model=AdminUserList)
async def list_users(
    _: PlatformAdminUser,
    service: AdminServiceDep,
    search: str | None = Query(default=None, max_length=120),
) -> AdminUserList:
    """Список зарегистрированных пользователей (без демо-гостей) для admin-панели."""
    return await service.list_users(search=search)


@router.get("/accounts", response_model=AdminAccountList)
async def list_accounts(
    _: PlatformAdminUser,
    service: AdminServiceDep,
    search: str | None = Query(default=None, max_length=120),
) -> AdminAccountList:
    """Список аккаунтов (владельцев команд) с текущим тарифом — для admin-панели."""
    return await service.list_accounts(search=search)


@router.get("/accounts/{owner_user_id}", response_model=AdminAccountDetail)
async def get_account(
    owner_user_id: uuid.UUID,
    _: PlatformAdminUser,
    service: AdminServiceDep,
) -> AdminAccountDetail:
    """Детали аккаунта: подписка и полный список команд владельца."""
    return await service.get_account(owner_user_id=owner_user_id)


@router.patch("/accounts/{owner_user_id}/plan", response_model=AdminAccountDetail)
async def grant_plan(
    owner_user_id: uuid.UUID,
    body: AdminGrantPlanRequest,
    admin: PlatformAdminUser,
    service: AdminServiceDep,
) -> AdminAccountDetail:
    """Выдаёт владельцу аккаунта тариф на срок (или без срока, если `days` не указан)."""
    return await service.grant_plan(
        owner_user_id=owner_user_id,
        plan=body.plan,
        days=body.days,
        granted_by=admin.id,
    )
