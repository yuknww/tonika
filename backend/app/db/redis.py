"""Redis-клиент и операции с refresh-токенами.

Singleton-клиент создаётся при первом обращении через get_settings().redis_url.
FastAPI-зависимость get_redis() предоставляет клиент без его закрытия.
"""

import logging
import uuid
from collections.abc import AsyncGenerator

import redis.asyncio as aioredis
from redis.asyncio import Redis

from app.core.config import get_settings

logger = logging.getLogger(__name__)

# Singleton: инициализируется при первом вызове get_redis()
_redis_client: Redis | None = None

# BRPOP в воркере блокирует до 5 с; socket_timeout клиента должен быть больше.
_REDIS_SOCKET_TIMEOUT_SECONDS = 30


def create_redis_client() -> Redis:
    """Создаёт Redis-клиент с таймаутами, совместимыми с blocking-командами (BRPOP)."""
    settings = get_settings()
    return aioredis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=5,
        socket_timeout=_REDIS_SOCKET_TIMEOUT_SECONDS,
    )


def _get_client() -> Redis:
    """Возвращает (или создаёт) singleton Redis-клиент."""
    global _redis_client
    if _redis_client is None:
        _redis_client = create_redis_client()
        settings = get_settings()
        host_hint = settings.redis_url.split("@")[-1]
        logger.info("Redis-клиент инициализирован", extra={"url_host": host_hint})
    return _redis_client


async def get_redis() -> AsyncGenerator[Redis, None]:
    """FastAPI-зависимость: предоставляет Redis-клиент через yield.

    Singleton не закрывается — он живёт всё время процесса.
    """
    yield _get_client()


async def save_refresh_jti(
    redis: Redis,
    *,
    jti: str,
    user_id: uuid.UUID,
    ttl_seconds: int,
) -> None:
    """Сохраняет jti refresh-токена в Redis с TTL.

    Ключ: `refresh:{jti}`, значение: str(user_id).
    """
    key = f"refresh:{jti}"
    await redis.set(key, str(user_id), ex=ttl_seconds)
    logger.debug("refresh jti сохранён", extra={"user_id": str(user_id)})


async def get_refresh_user_id(redis: Redis, *, jti: str) -> str | None:
    """Возвращает user_id по jti refresh-токена или None если не найден."""
    key = f"refresh:{jti}"
    # decode_responses=True гарантирует str, но тип redis-py шире — приводим явно.
    value = await redis.get(key)
    return None if value is None else str(value)


async def delete_refresh_jti(redis: Redis, *, jti: str) -> None:
    """Удаляет jti refresh-токена из Redis (logout / ротация)."""
    key = f"refresh:{jti}"
    await redis.delete(key)
    logger.debug("refresh jti удалён")
