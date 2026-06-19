"""Pydantic-схемы аутентификации и профиля текущего пользователя."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict


class TelegramLoginRequest(BaseModel):
    """Запрос входа через Telegram WebApp (initData)."""

    init_data: str


class RefreshRequest(BaseModel):
    """Запрос обновления пары токенов по refresh-токену."""

    refresh_token: str


class UserRead(BaseModel):
    """Публичное представление пользователя."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    display_name: str
    avatar_url: str | None = None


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


class MeRead(BaseModel):
    """Ответ эндпоинта «текущий пользователь» с его членствами."""

    user: UserRead
    memberships: list[MembershipBrief]


class TokenPair(BaseModel):
    """Пара JWT-токенов после успешной аутентификации."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserRead
