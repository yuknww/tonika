"""Pydantic-схемы аутентификации и профиля текущего пользователя."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class TelegramLoginRequest(BaseModel):
    """Запрос входа через Telegram WebApp (initData) или Login Widget."""

    init_data: str


class TelegramConfigRead(BaseModel):
    """Публичная конфигурация входа для фронтенда (Telegram + демо-доступ)."""

    bot_username: str | None = None
    bot_id: int | None = None
    # Включён ли демо-вход (`/auth/demo-login`) на этом сервере.
    demo_enabled: bool = False


class DevLoginRequest(BaseModel):
    """Запрос dev-входа без Telegram.

    Работает только при `environment == "dev"`. Оба поля опциональны: по умолчанию
    вход выполняется под главным демо-пользователем seed'а (telegram_id="1001").
    """

    telegram_id: str | None = None
    display_name: str | None = None


class RefreshRequest(BaseModel):
    """Запрос обновления пары токенов по refresh-токену."""

    refresh_token: str


class UserRead(BaseModel):
    """Публичное представление пользователя."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    display_name: str
    avatar_url: str | None = None
    # Одноразовый демо-гость (данные временные, авто-удаляются по TTL).
    is_demo: bool = False


class UserUpdate(BaseModel):
    """Частичное обновление профиля пользователя."""

    display_name: str | None = None
    avatar_url: str | None = None


class MembershipBrief(BaseModel):
    """Краткая информация о членстве для списка команд пользователя."""

    model_config = ConfigDict(from_attributes=True)

    team_id: UUID
    team_name: str
    access_level: str
    access_level_changed_at: datetime | None = None


class MeRead(BaseModel):
    """Ответ эндпоинта «текущий пользователь» с его членствами."""

    user: UserRead
    memberships: list[MembershipBrief]
    # Платформенный админ — межкомандный доступ к /admin/*, не access_level команды.
    is_platform_admin: bool = False


class TokenPair(BaseModel):
    """Пара JWT-токенов после успешной аутентификации."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserRead
