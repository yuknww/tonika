"""Эндпоинты аутентификации и профиля текущего пользователя."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.api.deps import AuthServiceDep, CurrentUser
from app.core.config import get_settings
from app.core.telegram import parse_bot_id_from_token
from app.schemas.auth import (
    DevLoginRequest,
    MembershipBrief,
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
async def get_telegram_config() -> TelegramConfigRead:
    """Публичная конфигурация для Telegram Login Widget (username бота)."""
    settings = get_settings()
    username = settings.telegram_bot_username.strip()
    bot_id = parse_bot_id_from_token(settings.telegram_bot_token)
    return TelegramConfigRead(
        bot_username=username or None,
        bot_id=bot_id,
        demo_enabled=settings.demo_enabled,
    )


@router.post("/auth/telegram", response_model=TokenPair)
async def login_via_telegram(
    body: TelegramLoginRequest,
    service: AuthServiceDep,
) -> TokenPair:
    """Вход через Telegram WebApp (initData)."""
    issued = await service.login_via_telegram(init_data=body.init_data)
    return TokenPair(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        user=UserRead.model_validate(issued.user),
    )


@router.post("/auth/dev-login", response_model=TokenPair)
async def dev_login(
    body: DevLoginRequest,
    service: AuthServiceDep,
) -> TokenPair:
    """Dev-вход без Telegram. Доступен только при `environment == "dev"` (иначе 404)."""
    issued = await service.dev_login(
        telegram_id=body.telegram_id,
        display_name=body.display_name,
    )
    return TokenPair(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        user=UserRead.model_validate(issued.user),
    )


@router.post("/auth/demo-login", response_model=TokenPair)
async def demo_login(
    request: Request,
    service: AuthServiceDep,
) -> TokenPair:
    """Демо-вход без Telegram. Доступен только при включённом `DEMO_ENABLED` (иначе 404)."""
    issued = await service.demo_login(client_ip=_client_ip(request))
    return TokenPair(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        user=UserRead.model_validate(issued.user),
    )


@router.post("/auth/refresh", response_model=TokenPair)
async def refresh_tokens(
    body: RefreshRequest,
    service: AuthServiceDep,
) -> TokenPair:
    """Обновляет пару access/refresh-токенов."""
    issued = await service.refresh(refresh_token=body.refresh_token)
    return TokenPair(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        user=UserRead.model_validate(issued.user),
    )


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
    data = await service.get_me(user=user)
    return MeRead(
        user=UserRead.model_validate(data.user),
        memberships=[MembershipBrief.model_validate(m) for m in data.memberships],
        is_platform_admin=data.is_platform_admin,
    )


@router.patch("/me", response_model=UserRead)
async def update_me(
    user: CurrentUser,
    body: UserUpdate,
    service: AuthServiceDep,
) -> UserRead:
    """Обновляет профиль текущего пользователя."""
    updated = await service.update_profile(user=user, payload=body)
    return UserRead.model_validate(updated)
