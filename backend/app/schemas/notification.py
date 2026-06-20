"""Pydantic-схемы уведомлений: каналы, личные настройки, объявления."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import NotificationChannelType


class ChannelCreate(BaseModel):
    """Запрос на привязку канала команды."""

    type: NotificationChannelType = NotificationChannelType.TELEGRAM_CHAT
    # Для email — адрес; для telegram_chat не нужен (chat_id придёт из бота по коду).
    target: str | None = Field(default=None, max_length=255)


class ChannelRead(BaseModel):
    """Канал команды."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    team_id: UUID
    type: str
    target: str
    is_enabled: bool
    created_at: datetime


class ChannelCreateResponse(BaseModel):
    """Результат привязки канала.

    Для telegram_chat возвращаем одноразовый код: лидер добавляет бота в чат
    и пишет там `/link <код>`. Для email канал создаётся сразу.
    """

    channel: ChannelRead | None = None
    link_code: str | None = None
    bot_username: str | None = None
    instructions: str | None = None


class PreferenceItem(BaseModel):
    """Одна настройка уведомления пользователя."""

    kind: str
    team_id: UUID | None = None
    via_email: bool = False
    via_telegram: bool = True


class PreferenceRead(PreferenceItem):
    """Настройка уведомления (для ответа)."""

    model_config = ConfigDict(from_attributes=True)


class PreferenceUpdate(BaseModel):
    """Пакетное обновление настроек уведомлений."""

    items: list[PreferenceItem] = Field(default_factory=list)


class NotifyRequest(BaseModel):
    """Запрос на объявление команде о событии."""

    announce_kind: str | None = None
    text: str | None = Field(default=None, max_length=1000)
