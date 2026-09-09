"""Одноразовые коды привязки группового Telegram-чата к команде.

Протокол: API выдаёт код (`issue`) и показывает лидеру инструкцию «/link <код>»;
бот, получив команду в чате, погашает код (`redeem`) и создаёт канал команды.
Код живёт в Redis ограниченное время и удаляется при первом использовании.
Обе стороны (API и бот) импортируют только этот модуль — префикс ключа не расползается.
"""

from __future__ import annotations

import secrets
import uuid

from redis.asyncio import Redis

LINK_CODE_PREFIX = "linkcode:"
LINK_CODE_TTL_SECONDS = 3600


async def issue(redis: Redis, *, team_id: uuid.UUID) -> str:
    """Создаёт код для команды и кладёт его в Redis на `LINK_CODE_TTL_SECONDS`."""
    code = secrets.token_urlsafe(6)
    await redis.set(f"{LINK_CODE_PREFIX}{code}", str(team_id), ex=LINK_CODE_TTL_SECONDS)
    return code


async def redeem(redis: Redis, *, code: str) -> uuid.UUID | None:
    """Гасит код: возвращает команду, для которой он выдан, и удаляет ключ.

    `None` — код неизвестен или истёк. Значение из Redis может прийти байтами
    (клиент без `decode_responses`), поэтому декодируем явно.
    """
    raw = await redis.get(f"{LINK_CODE_PREFIX}{code}")
    if raw is None:
        return None
    await redis.delete(f"{LINK_CODE_PREFIX}{code}")
    text = raw.decode() if isinstance(raw, bytes) else str(raw)
    try:
        return uuid.UUID(text)
    except ValueError:
        return None
