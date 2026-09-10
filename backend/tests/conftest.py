"""Конфигурация тестовой инфраструктуры: движок БД, сессия с откатом, фейковый Redis, клиент.

Паттерн: тестовая БД создаётся один раз через asyncio.run() в pytest_configure (вне loop
тестов), чтобы избежать конфликтов event loop asyncpg. Каждый тест получает свежий движок,
завёрнутую в savepoint-транзакцию сессию и фейковый Redis.
"""

from __future__ import annotations

import asyncio
import os
from collections.abc import AsyncGenerator
from typing import Any

import httpx
import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

import app.models  # noqa: F401 — регистрирует все модели в metadata
from app.db.base import Base
from app.db.redis import get_redis
from app.db.session import get_db
from app.main import create_app

ADMIN_URL = os.getenv(
    "TEST_ADMIN_DB_URL",
    "postgresql+asyncpg://tonika:tonika@localhost:5432/postgres",
)
TEST_DB_URL = os.getenv(
    "TEST_DB_URL",
    "postgresql+asyncpg://tonika:tonika@localhost:5432/tonika_test",
)


class FakePubSub:
    """Минимальный pub/sub для FakeRedis."""

    def __init__(self, redis: FakeRedis) -> None:
        self._redis = redis
        self._channels: set[str] = set()

    async def subscribe(self, *channels: str) -> None:
        for channel in channels:
            self._channels.add(channel)
            self._redis._subscribers.setdefault(channel, []).append(self)

    async def unsubscribe(self, *channels: str) -> None:
        for channel in channels:
            self._channels.discard(channel)
            subs = self._redis._subscribers.get(channel, [])
            if self in subs:
                subs.remove(self)

    async def get_message(
        self,
        *,
        ignore_subscribe_messages: bool = True,
        timeout: float | None = None,  # noqa: ASYNC109 (сигнатура redis-py)
    ) -> dict[str, str] | None:
        del ignore_subscribe_messages, timeout
        if not self._channels:
            return None
        for channel in self._channels:
            queue = self._redis._pubsub_queues.get(channel)
            if queue and queue:
                data = queue.pop(0)
                return {"type": "message", "data": data}
        return None

    async def aclose(self) -> None:
        for channel in list(self._channels):
            await self.unsubscribe(channel)


class FakePipeline:
    """Конвейер FakeRedis: копит команды и выполняет их одним `execute`."""

    def __init__(self, redis: FakeRedis) -> None:
        self._redis = redis
        self._ops: list[tuple[str, tuple[Any, ...]]] = []

    def incr(self, key: str) -> FakePipeline:
        """Ставит INCR в очередь конвейера."""
        self._ops.append(("incr", (key,)))
        return self

    def expire(self, key: str, seconds: int) -> FakePipeline:
        """Ставит EXPIRE в очередь конвейера."""
        self._ops.append(("expire", (key, seconds)))
        return self

    async def execute(self) -> list[Any]:
        """Выполняет накопленные команды по порядку и возвращает их результаты."""
        results: list[Any] = []
        for name, args in self._ops:
            results.append(await getattr(self._redis, name)(*args))
        self._ops.clear()
        return results


class FakeRedis:
    """Минимальный async-фейк Redis для тестов (строки + списки + pub/sub)."""

    def __init__(self) -> None:
        self._data: dict[str, str] = {}
        self._lists: dict[str, list[str]] = {}
        self._ttl: dict[str, int] = {}
        self._subscribers: dict[str, list[FakePubSub]] = {}
        self._pubsub_queues: dict[str, list[str]] = {}

    def pubsub(self) -> FakePubSub:
        return FakePubSub(self)

    def pipeline(self) -> FakePipeline:
        """Конвейер команд (в фейке — просто последовательное выполнение)."""
        return FakePipeline(self)

    async def publish(self, channel: str, message: str) -> int:
        """Публикует сообщение подписчикам канала."""
        self._pubsub_queues.setdefault(channel, []).append(message)
        return len(self._subscribers.get(channel, []))

    async def incr(self, key: str) -> int:
        """Инкрементирует числовое значение по ключу."""
        current = int(self._data.get(key, "0"))
        current += 1
        self._data[key] = str(current)
        return current

    async def expire(self, key: str, seconds: int) -> None:
        """Запоминает TTL (в тестах не истекает)."""
        self._ttl[key] = seconds

    async def set(self, key: str, value: str, *, ex: int | None = None) -> None:
        """Сохраняет значение по ключу (TTL игнорируется)."""
        self._data[key] = value

    async def get(self, key: str) -> str | None:
        """Возвращает значение или None."""
        return self._data.get(key)

    async def getdel(self, key: str) -> str | None:
        """Атомарно возвращает значение и удаляет ключ."""
        self._ttl.pop(key, None)
        return self._data.pop(key, None)

    async def delete(self, key: str) -> None:
        """Удаляет ключ (строку или список)."""
        self._data.pop(key, None)
        self._lists.pop(key, None)

    async def lpush(self, key: str, value: str) -> int:
        """Кладёт значение в начало списка."""
        self._lists.setdefault(key, []).insert(0, value)
        return len(self._lists[key])

    async def rpop(self, key: str) -> str | None:
        """Снимает значение с конца списка."""
        items = self._lists.get(key)
        if not items:
            return None
        return items.pop()

    async def brpop(
        self,
        keys: list[str],
        timeout: int = 0,  # noqa: ASYNC109 (сигнатура redis-py)
    ) -> tuple[str, str] | None:
        """Снимает значение с конца первого непустого списка (без блокировки)."""
        for key in keys:
            value = await self.rpop(key)
            if value is not None:
                return (key, value)
        return None

    async def llen(self, key: str) -> int:
        """Длина списка."""
        return len(self._lists.get(key, []))


async def _create_test_db() -> None:
    """Создаёт тестовую БД и применяет схему (выполняется один раз через asyncio.run)."""
    admin = create_async_engine(ADMIN_URL, isolation_level="AUTOCOMMIT")
    async with admin.connect() as conn:
        await conn.execute(text("DROP DATABASE IF EXISTS tonika_test WITH (FORCE)"))
        await conn.execute(text("CREATE DATABASE tonika_test"))
    await admin.dispose()

    engine = create_async_engine(TEST_DB_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()


def pytest_configure(config: pytest.Config) -> None:
    """Создаёт тестовую БД один раз до старта тестовой сессии.

    Выполняется синхронно через asyncio.run, поэтому не зависит от event loop тестов.
    """
    # Пропускаем при сборе без запуска (--collect-only) или в дочерних воркерах xdist.
    if getattr(config, "workerinput", None) is not None:
        return
    asyncio.run(_create_test_db())


@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    """Сессия БД, завёрнутая в savepoint-транзакцию с откатом после теста.

    Каждый тест получает свежий движок (на своём event loop), что исключает
    конфликты asyncpg «attached to a different loop».
    """
    engine = create_async_engine(TEST_DB_URL)
    connection = await engine.connect()
    trans = await connection.begin()
    session = AsyncSession(
        bind=connection,
        expire_on_commit=False,
        join_transaction_mode="create_savepoint",
    )
    try:
        yield session
    finally:
        await session.close()
        await trans.rollback()
        await connection.close()
    await engine.dispose()


@pytest_asyncio.fixture
async def redis_fake() -> FakeRedis:
    """Возвращает чистый экземпляр FakeRedis для теста."""
    return FakeRedis()


@pytest_asyncio.fixture
async def client(
    db_session: AsyncSession, redis_fake: FakeRedis
) -> AsyncGenerator[httpx.AsyncClient, None]:
    """ASGI-клиент с переопределёнными зависимостями БД и Redis."""
    app = create_app()

    async def _get_db() -> AsyncGenerator[AsyncSession, None]:
        yield db_session

    async def _get_redis() -> AsyncGenerator[FakeRedis, None]:
        yield redis_fake

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_redis] = _get_redis

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        yield c

    app.dependency_overrides.clear()
