"""Лимиты частоты импорта на команду: обычный предпросмотр и дорогие AI-запросы.

Счётчики в Redis со скользящим окном в минуту; превышение — `ValidationError`
с понятным пользователю текстом.
"""

from __future__ import annotations

import uuid

from redis.asyncio import Redis

from app.core.errors import ValidationError

PREVIEW_MAX_PER_WINDOW = 10
AI_MAX_PER_WINDOW = 3
WINDOW_SECONDS = 60

_PREVIEW_KEY = "song_import:preview:{team_id}"
_AI_KEY = "song_import:ai:{team_id}"


async def check_preview_rate_limit(redis: Redis, *, team_id: uuid.UUID) -> None:
    """Не больше `PREVIEW_MAX_PER_WINDOW` предпросмотров в минуту на команду."""
    await _check(
        redis,
        key=_PREVIEW_KEY.format(team_id=team_id),
        limit=PREVIEW_MAX_PER_WINDOW,
        message="Слишком много запросов импорта. Подождите минуту.",
    )


async def check_ai_rate_limit(redis: Redis, *, team_id: uuid.UUID) -> None:
    """Не больше `AI_MAX_PER_WINDOW` AI-распознаваний в минуту на команду."""
    await _check(
        redis,
        key=_AI_KEY.format(team_id=team_id),
        limit=AI_MAX_PER_WINDOW,
        message="Слишком много AI-запросов. Подождите минуту.",
    )


async def _check(redis: Redis, *, key: str, limit: int, message: str) -> None:
    """Инкрементирует счётчик окна и проверяет лимит.

    `INCR` и `EXPIRE` уходят одним конвейером: раздельными командами сбой между ними
    оставлял бы счётчик без TTL, и команда получала бы отказ до ручного удаления ключа.
    """
    pipe = redis.pipeline()
    pipe.incr(key)
    pipe.expire(key, WINDOW_SECONDS)
    count, _ = await pipe.execute()
    if count > limit:
        raise ValidationError(message)
