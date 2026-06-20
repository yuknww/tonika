"""Redis-очередь задач уведомлений.

Задача — это JSON-словарь вида `{"kind": <NotificationKind>, ...ids}`.
API кладёт задачи через `enqueue`, воркер забирает их через `dequeue`.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from redis.asyncio import Redis

from app.core.config import get_settings

logger = logging.getLogger(__name__)


async def enqueue(redis: Redis, task: dict[str, Any]) -> None:
    """Кладёт задачу уведомления в очередь (LPUSH)."""
    key = get_settings().notify_queue_key
    await redis.lpush(key, json.dumps(task))
    logger.debug("Задача уведомления поставлена", extra={"kind": task.get("kind")})


async def dequeue(redis: Redis, *, block_seconds: int = 5) -> dict[str, Any] | None:
    """Забирает задачу из очереди (BRPOP с таймаутом). None — если очередь пуста."""
    key = get_settings().notify_queue_key
    result = await redis.brpop([key], timeout=block_seconds)
    if result is None:
        return None
    # BRPOP возвращает (key, value); value — JSON-строка.
    _, raw = result
    data: dict[str, Any] = json.loads(raw)
    return data
