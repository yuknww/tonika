"""Одноразовые коды привязки группового Telegram-чата к команде.

Протокол: API выдаёт код (`issue`) и показывает лидеру инструкцию «/link <код>»;
бот, получив команду в чате, погашает код (`redeem`) и создаёт канал команды.
Код живёт в Redis ограниченное время и гасится при первом использовании.
Обе стороны (API и бот) импортируют только этот модуль — префикс ключа не расползается.

Гашение атомарно (`GETDEL`), поэтому параллельные `/link` с одним кодом не могут
погасить его дважды. Если запись канала после этого не удалась, вызывающий обязан
вернуть код через `restore` — иначе транзиентный сбой БД сжёг бы код безвозвратно.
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
    """Атомарно гасит код: возвращает команду, для которой он выдан.

    Чтение и удаление — одной командой `GETDEL`, иначе два параллельных `/link`
    успели бы прочитать код до удаления и создать по каналу.

    `None` — код неизвестен или истёк. Значение из Redis может прийти байтами
    (клиент без `decode_responses`), поэтому декодируем явно.
    """
    raw = await redis.getdel(f"{LINK_CODE_PREFIX}{code}")
    if raw is None:
        return None
    text = raw.decode() if isinstance(raw, bytes) else str(raw)
    try:
        return uuid.UUID(text)
    except ValueError:
        return None


async def restore(redis: Redis, *, code: str, team_id: uuid.UUID) -> None:
    """Возвращает погашенный код в Redis, если канал создать не удалось.

    TTL отсчитывается заново: точный остаток прежнего окна `GETDEL` не сохраняет,
    а вернуть лидеру рабочий код важнее, чем соблюсти исходный срок.
    """
    await redis.set(f"{LINK_CODE_PREFIX}{code}", str(team_id), ex=LINK_CODE_TTL_SECONDS)
