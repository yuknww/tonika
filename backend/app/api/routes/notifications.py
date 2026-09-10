"""Эндпоинты уведомлений: каналы команды, объявления, личные настройки."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import (
    AssignmentServiceDep,
    CurrentUser,
    EventServiceDep,
    NotificationSettingsServiceDep,
    require_access,
)
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.schemas.common import QueuedRead
from app.schemas.notification import (
    ChannelCreate,
    ChannelCreateResponse,
    ChannelRead,
    NotifyRequest,
    PreferenceRead,
    PreferenceUpdate,
)

router = APIRouter(tags=["notifications"])


@router.get("/teams/{team_id}/notification-channels", response_model=list[ChannelRead])
async def list_channels(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    service: NotificationSettingsServiceDep,
) -> list[ChannelRead]:
    """Список каналов команды."""
    return await service.list_channels(team_id=team_id)


@router.post(
    "/teams/{team_id}/notification-channels",
    response_model=ChannelCreateResponse,
    status_code=201,
)
async def create_channel(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    body: ChannelCreate,
    service: NotificationSettingsServiceDep,
) -> ChannelCreateResponse:
    """Привязывает канал команды.

    telegram_chat: возвращает одноразовый код для команды `/link` в чате.
    email: создаёт канал сразу (нужен target).
    """
    return await service.create_channel(team_id=team_id, payload=body)


@router.delete("/teams/{team_id}/notification-channels/{channel_id}", status_code=204)
async def delete_channel(
    team_id: uuid.UUID,
    channel_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    service: NotificationSettingsServiceDep,
) -> Response:
    """Отвязывает канал команды."""
    await service.delete_channel(team_id=team_id, channel_id=channel_id)
    return Response(status_code=204)


@router.post(
    "/teams/{team_id}/events/{event_id}/notify",
    response_model=QueuedRead,
    status_code=202,
)
async def notify_team(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    body: NotifyRequest,
    service: EventServiceDep,
) -> QueuedRead:
    """Ставит в очередь объявление команде о событии."""
    return await service.announce(team_id=team_id, event_id=event_id, payload=body)


@router.post(
    "/teams/{team_id}/events/{event_id}/remind-unconfirmed",
    response_model=QueuedRead,
    status_code=202,
)
async def remind_unconfirmed(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    service: AssignmentServiceDep,
) -> QueuedRead:
    """Ставит в очередь напоминание не ответившим участникам события."""
    return await service.remind_unconfirmed(team_id=team_id, event_id=event_id)


@router.get("/me/notification-preferences", response_model=list[PreferenceRead])
async def get_preferences(
    user: CurrentUser,
    service: NotificationSettingsServiceDep,
) -> list[PreferenceRead]:
    """Личные настройки уведомлений текущего пользователя."""
    return await service.list_preferences(user_id=user.id)


@router.put("/me/notification-preferences", response_model=list[PreferenceRead])
async def update_preferences(
    user: CurrentUser,
    body: PreferenceUpdate,
    service: NotificationSettingsServiceDep,
) -> list[PreferenceRead]:
    """Обновляет (upsert) личные настройки уведомлений."""
    return await service.update_preferences(user_id=user.id, payload=body)
