"""Публикация real-time событий в Redis pub/sub."""

from __future__ import annotations

import logging
import uuid

from redis.asyncio import Redis

from app.core.config import get_settings
from app.realtime.events import RealtimeEnvelope, RealtimeEvent

logger = logging.getLogger(__name__)


class RealtimePublisher:
    """Публикует in-app события в Redis для доставки через SSE."""

    def __init__(self, redis: Redis) -> None:
        self._redis = redis
        settings = get_settings()
        self._enabled = settings.realtime_enabled
        self._bus_channel = settings.realtime_bus_channel

    async def publish_to_user(self, user_id: uuid.UUID, event: RealtimeEvent) -> None:
        """Доставляет событие конкретному пользователю."""
        if not self._enabled:
            return
        envelope = RealtimeEnvelope(target_type="user", target_id=user_id, event=event)
        await self._publish(envelope)

    async def publish_to_team(
        self,
        team_id: uuid.UUID,
        event: RealtimeEvent,
        *,
        exclude_user_id: uuid.UUID | None = None,
    ) -> None:
        """Широковещательно доставляет событие участникам команды на сайте."""
        if not self._enabled:
            return
        envelope = RealtimeEnvelope(
            target_type="team",
            target_id=team_id,
            event=event,
            exclude_user_id=exclude_user_id,
        )
        await self._publish(envelope)

    async def _publish(self, envelope: RealtimeEnvelope) -> None:
        payload = envelope.model_dump_json()
        await self._redis.publish(self._bus_channel, payload)
        logger.debug(
            "Real-time событие опубликовано",
            extra={
                "target_type": envelope.target_type,
                "target_id": str(envelope.target_id),
                "event_type": envelope.event.type,
            },
        )
