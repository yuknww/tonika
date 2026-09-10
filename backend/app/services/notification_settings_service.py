"""Сервис настроек уведомлений: каналы команды и личные предпочтения участника.

Экранный сервис вкладки «Уведомления»: привязка группового Telegram-чата через одноразовый
код (`app.notifications.link_codes`), email-каналы, личные настройки `via_telegram`/`via_email`.
Постановкой задач в очередь занимается `NotificationService` — здесь только настройки.
Наружу отдаёт Pydantic-схемы `app.schemas.notification`; транзакции — здесь.
"""

from __future__ import annotations

import uuid

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import NotFoundError, ValidationError
from app.models.enums import NotificationChannelType, NotificationPreferenceKind
from app.notifications import link_codes
from app.repositories import membership_repo, notification_repo
from app.schemas.notification import (
    ChannelCreate,
    ChannelCreateResponse,
    ChannelRead,
    PreferenceRead,
    PreferenceUpdate,
)


class NotificationSettingsService:
    """Каналы команды и личные настройки уведомлений."""

    def __init__(self, db: AsyncSession, redis: Redis) -> None:
        self._db = db
        self._redis = redis

    async def list_channels(self, *, team_id: uuid.UUID) -> list[ChannelRead]:
        """Каналы команды (групповые чаты, email)."""
        channels = await notification_repo.list_channels(self._db, team_id=team_id)
        return [ChannelRead.model_validate(c) for c in channels]

    async def create_channel(
        self, *, team_id: uuid.UUID, payload: ChannelCreate
    ) -> ChannelCreateResponse:
        """Привязывает канал команды.

        `telegram_chat`: выдаёт одноразовый код для команды `/link` в групповом чате —
        сам канал создаст бот, когда код погасят. `email`: создаёт канал сразу.

        Raises:
            ValidationError: для email-канала не указан адрес.
        """
        if payload.type == NotificationChannelType.TELEGRAM_CHAT:
            code = await link_codes.issue(self._redis, team_id=team_id)
            username = get_settings().telegram_bot_username
            return ChannelCreateResponse(
                link_code=code,
                bot_username=username or None,
                instructions=(
                    f"Добавь бота в групповой чат команды и отправь там команду /link {code}"
                ),
            )

        if not payload.target:
            raise ValidationError("Для email-канала нужен target")
        channel = await notification_repo.create_channel(
            self._db, team_id=team_id, type_=payload.type, target=payload.target
        )
        await self._db.commit()
        await self._db.refresh(channel)
        return ChannelCreateResponse(channel=ChannelRead.model_validate(channel))

    async def delete_channel(self, *, team_id: uuid.UUID, channel_id: uuid.UUID) -> None:
        """Отвязывает канал команды.

        Raises:
            NotFoundError: канал не найден или принадлежит другой команде.
        """
        channel = await notification_repo.get_channel(self._db, channel_id=channel_id)
        if channel is None or channel.team_id != team_id:
            raise NotFoundError("Канал не найден")
        await notification_repo.delete_channel(self._db, channel=channel)
        await self._db.commit()

    async def link_telegram_chat(self, *, code: str, chat_id: str) -> ChannelRead | None:
        """Гасит код привязки и создаёт канал группового чата (вызывается ботом).

        Код гасится атомарно, но возвращается в Redis, если запись канала не удалась:
        иначе транзиентный сбой БД сжигал бы код и лидеру пришлось бы выпускать новый.
        Повторная привязка того же чата отдаёт существующий канал — уникального
        индекса на (team_id, type, target) нет, а рассылка каналы не дедуплицирует.

        Returns:
            Канал группового чата или `None`, если код неизвестен или истёк.
        """
        team_id = await link_codes.redeem(self._redis, code=code)
        if team_id is None:
            return None
        try:
            channel = await notification_repo.get_channel_by_target(
                self._db,
                team_id=team_id,
                type_=NotificationChannelType.TELEGRAM_CHAT,
                target=chat_id,
            )
            if channel is None:
                channel = await notification_repo.create_channel(
                    self._db,
                    team_id=team_id,
                    type_=NotificationChannelType.TELEGRAM_CHAT,
                    target=chat_id,
                )
            await self._db.commit()
        except Exception:
            await self._db.rollback()
            await link_codes.restore(self._redis, code=code, team_id=team_id)
            raise
        await self._db.refresh(channel)
        return ChannelRead.model_validate(channel)

    async def list_preferences(self, *, user_id: uuid.UUID) -> list[PreferenceRead]:
        """Личные настройки уведомлений пользователя."""
        prefs = await notification_repo.list_preferences(self._db, user_id=user_id)
        return [PreferenceRead.model_validate(p) for p in prefs]

    async def update_preferences(
        self, *, user_id: uuid.UUID, payload: PreferenceUpdate
    ) -> list[PreferenceRead]:
        """Обновляет (upsert) личные настройки и возвращает актуальный список.

        `team_id` приходит из тела запроса, поэтому членство проверяем явно: без этого
        неизвестная команда падала бы нарушением FK (500), а чужая — молча записывала
        бы настройки для команды, в которую пользователь не входит.

        Raises:
            ValidationError: неизвестный тип уведомления.
            NotFoundError: команда не найдена или пользователь в ней не состоит.
        """
        valid_kinds = set(NotificationPreferenceKind)
        for item in payload.items:
            if item.kind not in valid_kinds:
                raise ValidationError(f"Недопустимый тип уведомления: {item.kind}")
            if item.team_id is not None:
                membership = await membership_repo.get_by_user_team(
                    self._db, user_id=user_id, team_id=item.team_id
                )
                if membership is None:
                    raise NotFoundError("Команда не найдена")
            await notification_repo.upsert_preference(
                self._db,
                user_id=user_id,
                team_id=item.team_id,
                kind=item.kind,
                via_email=item.via_email,
                via_telegram=item.via_telegram,
            )
        await self._db.commit()
        return await self.list_preferences(user_id=user_id)
