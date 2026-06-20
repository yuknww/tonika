"""Эндпоинты уведомлений: каналы команды, объявления, личные настройки."""

from __future__ import annotations

import secrets
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.api.deps import (
    CurrentUser,
    DbSession,
    NotificationServiceDep,
    RedisDep,
    require_access,
)
from app.bot.handlers import LINK_CODE_PREFIX
from app.core.config import get_settings
from app.core.errors import NotFoundError, ValidationError
from app.models.enums import AccessLevel, NotificationChannelType, NotificationPreferenceKind
from app.models.membership import Membership
from app.repositories import event_repo, notification_repo
from app.schemas.notification import (
    ChannelCreate,
    ChannelCreateResponse,
    ChannelRead,
    NotifyRequest,
    PreferenceRead,
    PreferenceUpdate,
)

router = APIRouter(tags=["notifications"])

# Время жизни одноразового кода привязки группового чата (секунды).
_LINK_CODE_TTL = 3600


@router.get(
    "/teams/{team_id}/notification-channels", response_model=list[ChannelRead]
)
async def list_channels(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    db: DbSession,
) -> list[ChannelRead]:
    """Список каналов команды."""
    channels = await notification_repo.list_channels(db, team_id=team_id)
    return [ChannelRead.model_validate(c) for c in channels]


@router.post(
    "/teams/{team_id}/notification-channels",
    response_model=ChannelCreateResponse,
    status_code=201,
)
async def create_channel(
    team_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    body: ChannelCreate,
    db: DbSession,
    redis: RedisDep,
) -> ChannelCreateResponse:
    """Привязывает канал команды.

    telegram_chat: возвращает одноразовый код для команды `/link` в чате.
    email: создаёт канал сразу (нужен target).
    """
    if body.type == NotificationChannelType.TELEGRAM_CHAT:
        code = secrets.token_urlsafe(6)
        await redis.set(f"{LINK_CODE_PREFIX}{code}", str(team_id), ex=_LINK_CODE_TTL)
        username = get_settings().telegram_bot_username
        return ChannelCreateResponse(
            link_code=code,
            bot_username=username or None,
            instructions=(
                "Добавь бота в групповой чат команды и отправь там команду "
                f"/link {code}"
            ),
        )

    if not body.target:
        raise ValidationError("Для email-канала нужен target")
    channel = await notification_repo.create_channel(
        db, team_id=team_id, type_=body.type, target=body.target
    )
    await db.commit()
    await db.refresh(channel)
    return ChannelCreateResponse(channel=ChannelRead.model_validate(channel))


@router.delete(
    "/teams/{team_id}/notification-channels/{channel_id}", status_code=204
)
async def delete_channel(
    team_id: uuid.UUID,
    channel_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    db: DbSession,
) -> Response:
    """Отвязывает канал команды."""
    channel = await notification_repo.get_channel(db, channel_id=channel_id)
    if channel is None or channel.team_id != team_id:
        raise NotFoundError("Канал не найден")
    await notification_repo.delete_channel(db, channel=channel)
    await db.commit()
    return Response(status_code=204)


@router.post(
    "/teams/{team_id}/events/{event_id}/notify", status_code=202
)
async def notify_team(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    body: NotifyRequest,
    db: DbSession,
    notifier: NotificationServiceDep,
) -> dict[str, str]:
    """Ставит в очередь объявление команде о событии."""
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=event_id)
    if event is None:
        raise NotFoundError("Событие не найдено")
    await notifier.announce(
        team_id=team_id,
        event_id=event_id,
        announce_kind=body.announce_kind or "event_created",
        text=body.text,
    )
    return {"status": "queued"}


@router.post(
    "/teams/{team_id}/events/{event_id}/remind-unconfirmed", status_code=202
)
async def remind_unconfirmed(
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    _: Annotated[Membership, Depends(require_access(AccessLevel.LEADER))],
    db: DbSession,
    notifier: NotificationServiceDep,
) -> dict[str, str]:
    """Ставит в очередь напоминание не ответившим участникам события."""
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=event_id)
    if event is None:
        raise NotFoundError("Событие не найдено")
    await notifier.remind_unconfirmed(team_id=team_id, event_id=event_id)
    return {"status": "queued"}


@router.get("/me/notification-preferences", response_model=list[PreferenceRead])
async def get_preferences(
    user: CurrentUser,
    db: DbSession,
) -> list[PreferenceRead]:
    """Личные настройки уведомлений текущего пользователя."""
    prefs = await notification_repo.list_preferences(db, user_id=user.id)
    return [PreferenceRead.model_validate(p) for p in prefs]


@router.put("/me/notification-preferences", response_model=list[PreferenceRead])
async def update_preferences(
    user: CurrentUser,
    body: PreferenceUpdate,
    db: DbSession,
) -> list[PreferenceRead]:
    """Обновляет (upsert) личные настройки уведомлений."""
    valid_kinds = set(NotificationPreferenceKind)
    for item in body.items:
        if item.kind not in valid_kinds:
            raise ValidationError(f"Недопустимый тип уведомления: {item.kind}")
        await notification_repo.upsert_preference(
            db,
            user_id=user.id,
            team_id=item.team_id,
            kind=item.kind,
            via_email=item.via_email,
            via_telegram=item.via_telegram,
        )
    await db.commit()
    prefs = await notification_repo.list_preferences(db, user_id=user.id)
    return [PreferenceRead.model_validate(p) for p in prefs]
