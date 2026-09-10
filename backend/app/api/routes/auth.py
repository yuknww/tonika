"""Эндпоинты аутентификации и профиля текущего пользователя."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.api.deps import AuthServiceDep, CurrentUser, TelegramConfigDep
from app.schemas.auth import (
    DevLoginRequest,
    MeRead,
    RefreshRequest,
    TelegramConfigRead,
    TelegramLoginRequest,
    TokenPair,
    UserRead,
    UserUpdate,
)

router = APIRouter(tags=["auth"])


def _client_ip(request: Request) -> str | None:
    """IP клиента: первый хоп X-Forwarded-For (за Caddy) или прямой адрес соединения."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


@router.get("/auth/telegram-config", response_model=TelegramConfigRead)
async def get_telegram_config(config: TelegramConfigDep) -> TelegramConfigRead:
    """Публичная конфигурация для Telegram Login Widget (username бота)."""
    return config


@router.post("/auth/telegram", response_model=TokenPair)
async def login_via_telegram(
    body: TelegramLoginRequest,
    service: AuthServiceDep,
) -> TokenPair:
    """Вход через Telegram WebApp (initData)."""
    return await service.login_via_telegram(init_data=body.init_data)


@router.post("/auth/dev-login", response_model=TokenPair)
async def dev_login(
    body: DevLoginRequest,
    service: AuthServiceDep,
) -> TokenPair:
    """Dev-вход без Telegram. Доступен только при `environment == "dev"` (иначе 404)."""
    return await service.dev_login(
        telegram_id=body.telegram_id,
        display_name=body.display_name,
    )


@router.post("/auth/demo-login", response_model=TokenPair)
async def demo_login(
    request: Request,
    service: AuthServiceDep,
) -> TokenPair:
    """Демо-вход без Telegram. Доступен только при включённом `DEMO_ENABLED` (иначе 404)."""
    return await service.demo_login(client_ip=_client_ip(request))


@router.post("/auth/refresh", response_model=TokenPair)
async def refresh_tokens(
    body: RefreshRequest,
    service: AuthServiceDep,
) -> TokenPair:
    """Обновляет пару access/refresh-токенов."""
    return await service.refresh(refresh_token=body.refresh_token)


@router.post("/auth/logout", status_code=204)
async def logout(
    user: CurrentUser,
    body: RefreshRequest,
    service: AuthServiceDep,
) -> None:
    """Выход из аккаунта (отзыв refresh-токена)."""
    await service.logout(refresh_token=body.refresh_token)


@router.get("/me", response_model=MeRead)
async def get_me(
    user: CurrentUser,
    service: AuthServiceDep,
) -> MeRead:
    """Возвращает профиль текущего пользователя и его членства."""
    return await service.get_me(user=user)


@router.patch("/me", response_model=UserRead)
async def update_me(
    user: CurrentUser,
    body: UserUpdate,
    service: AuthServiceDep,
) -> UserRead:
    """Обновляет профиль текущего пользователя."""
    return await service.update_profile(user=user, payload=body)
