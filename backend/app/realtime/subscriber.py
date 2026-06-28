"""Фоновый подписчик Redis pub/sub → локальные SSE-подключения."""

from __future__ import annotations

import asyncio
import contextlib
import logging
import uuid

from redis.asyncio import Redis

from app.core.config import get_settings
from app.realtime.connections import connection_manager
from app.realtime.events import RealtimeEnvelope
from app.realtime.types import RealtimeEventType

logger = logging.getLogger(__name__)

_subscriber_task: asyncio.Task[None] | None = None


def _sync_team_snapshot(envelope: RealtimeEnvelope) -> None:
    """Обновляет снимок team_ids SSE-подключений при join/leave."""
    user_id_raw = envelope.event.payload.get("user_id")
    if not user_id_raw:
        return
    user_id = uuid.UUID(str(user_id_raw))
    team_id = envelope.event.team_id
    if envelope.event.type == RealtimeEventType.MEMBERSHIP_JOINED:
        connection_manager.add_team_for_user(user_id, team_id)
    elif envelope.event.type == RealtimeEventType.MEMBERSHIP_REMOVED:
        connection_manager.remove_team_for_user(user_id, team_id)


async def _dispatch_loop(redis: Redis) -> None:
    """Слушает шину real-time и пересылает события в ConnectionManager."""
    settings = get_settings()
    if not settings.realtime_enabled:
        return

    pubsub = redis.pubsub()
    await pubsub.subscribe(settings.realtime_bus_channel)
    logger.info(
        "Real-time subscriber запущен",
        extra={"channel": settings.realtime_bus_channel},
    )

    try:
        while True:
            message = await pubsub.get_message(
                ignore_subscribe_messages=True,
                timeout=1.0,
            )
            if message is None:
                await asyncio.sleep(0.05)
                continue
            if message.get("type") != "message":
                continue

            raw = message.get("data")
            if not isinstance(raw, str):
                continue

            try:
                envelope = RealtimeEnvelope.model_validate_json(raw)
            except Exception:
                logger.exception("Не удалось разобрать real-time envelope")
                continue

            _sync_team_snapshot(envelope)

            data = envelope.event.model_dump_json()
            if envelope.target_type == "user":
                await connection_manager.send_to_user(envelope.target_id, data)
            else:
                await connection_manager.send_to_team(
                    envelope.target_id,
                    data,
                    exclude_user_id=envelope.exclude_user_id,
                )
    except asyncio.CancelledError:
        logger.info("Real-time subscriber остановлен")
        raise
    finally:
        with contextlib.suppress(Exception):
            await pubsub.unsubscribe(settings.realtime_bus_channel)
            await pubsub.close()


async def start_realtime_subscriber(redis: Redis) -> None:
    """Запускает фоновую задачу подписчика (idempotent)."""
    global _subscriber_task
    if _subscriber_task is not None and not _subscriber_task.done():
        return
    _subscriber_task = asyncio.create_task(_dispatch_loop(redis), name="realtime-subscriber")


async def stop_realtime_subscriber() -> None:
    """Останавливает фоновую задачу подписчика."""
    global _subscriber_task
    if _subscriber_task is None:
        return
    _subscriber_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await _subscriber_task
    _subscriber_task = None
