"""Сервис уведомлений: постановка задач в очередь и проверка личных настроек.

API-процесс не отправляет уведомления синхронно — он лишь кладёт задачу в Redis.
Реальную отправку выполняет воркер (`app.worker`) через Telegram Bot API.
"""

from __future__ import annotations

import logging
import uuid

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import NotificationKind
from app.notifications.queue import enqueue
from app.repositories import notification_repo

logger = logging.getLogger(__name__)


class NotificationService:
    """Высокоуровневые операции постановки уведомлений в очередь."""

    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    async def assignment_created(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        assignment_id: uuid.UUID,
    ) -> None:
        """Уведомить участника о новом назначении (ЛС с кнопками)."""
        await enqueue(
            self._redis,
            {
                "kind": NotificationKind.ASSIGNMENT_CREATED,
                "team_id": str(team_id),
                "event_id": str(event_id),
                "assignment_id": str(assignment_id),
            },
        )

    async def assignment_withdrawn(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        assignment_id: uuid.UUID,
    ) -> None:
        """Уведомить лидеров, что участник отозвал согласие."""
        await enqueue(
            self._redis,
            {
                "kind": NotificationKind.ASSIGNMENT_WITHDRAWN,
                "team_id": str(team_id),
                "event_id": str(event_id),
                "assignment_id": str(assignment_id),
            },
        )

    async def assignment_status_sync(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        assignment_id: uuid.UUID,
    ) -> None:
        """Синхронизировать Telegram-сообщение с актуальным статусом (ответ из app)."""
        await enqueue(
            self._redis,
            {
                "kind": NotificationKind.ASSIGNMENT_STATUS_SYNC,
                "team_id": str(team_id),
                "event_id": str(event_id),
                "assignment_id": str(assignment_id),
            },
        )

    async def remind_unconfirmed(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
    ) -> None:
        """Напомнить не ответившим участникам события (по кнопке лидера)."""
        await enqueue(
            self._redis,
            {
                "kind": NotificationKind.UNCONFIRMED_REMINDER,
                "team_id": str(team_id),
                "event_id": str(event_id),
            },
        )

    async def event_cancelled(
        self,
        *,
        team_id: uuid.UUID,
        user_id: uuid.UUID,
        event_title: str,
        service_datetime: str,
        role_names: list[str],
    ) -> None:
        """Уведомить участника об отмене служения (snapshot до удаления события)."""
        await enqueue(
            self._redis,
            {
                "kind": NotificationKind.EVENT_CANCELLED,
                "team_id": str(team_id),
                "user_id": str(user_id),
                "event_title": event_title,
                "service_datetime": service_datetime,
                "role_names": role_names,
            },
        )

    async def access_level_changed(
        self,
        *,
        team_id: uuid.UUID,
        membership_id: uuid.UUID,
        old_level: str,
        new_level: str,
    ) -> None:
        """Уведомить участника о смене access_level."""
        await enqueue(
            self._redis,
            {
                "kind": NotificationKind.ACCESS_LEVEL_CHANGED,
                "team_id": str(team_id),
                "membership_id": str(membership_id),
                "old_level": old_level,
                "new_level": new_level,
            },
        )

    async def ownership_transferred(
        self,
        *,
        team_id: uuid.UUID,
        new_owner_user_id: uuid.UUID,
        former_owner_user_id: uuid.UUID,
    ) -> None:
        """Уведомить нового и бывшего владельца о передаче команды."""
        await enqueue(
            self._redis,
            {
                "kind": NotificationKind.OWNERSHIP_TRANSFERRED,
                "team_id": str(team_id),
                "new_owner_user_id": str(new_owner_user_id),
                "former_owner_user_id": str(former_owner_user_id),
            },
        )

    async def announce(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        announce_kind: str,
        text: str | None = None,
    ) -> None:
        """Объявление в групповой чат команды (служение/сет-лист/произвольное)."""
        await enqueue(
            self._redis,
            {
                "kind": "announce",
                "announce_kind": announce_kind,
                "team_id": str(team_id),
                "event_id": str(event_id),
                "text": text,
            },
        )


async def wants_telegram(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    team_id: uuid.UUID | None,
    kind: str,
) -> bool:
    """Возвращает True, если пользователь согласен получать уведомление этого типа в Telegram.

    По умолчанию (нет записи настроек) — согласен. Сначала ищем настройку в контексте
    команды, затем глобальную (`team_id IS NULL`).
    """
    pref = await notification_repo.get_preference(db, user_id=user_id, team_id=team_id, kind=kind)
    if pref is None and team_id is not None:
        pref = await notification_repo.get_preference(db, user_id=user_id, team_id=None, kind=kind)
    if pref is None:
        return True
    return pref.via_telegram
