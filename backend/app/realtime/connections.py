"""In-memory менеджер SSE-подключений текущего процесса API."""

from __future__ import annotations

import asyncio
import logging
import uuid

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Хранит локальные SSE-очереди и маршрутизирует события подписчикам."""

    def __init__(self) -> None:
        self._queues: set[asyncio.Queue[str | None]] = set()
        self._queue_meta: dict[asyncio.Queue[str | None], tuple[uuid.UUID, set[uuid.UUID]]] = {}

    def connect(self, *, user_id: uuid.UUID, team_ids: set[uuid.UUID]) -> asyncio.Queue[str | None]:
        """Регистрирует новое SSE-подключение."""
        queue: asyncio.Queue[str | None] = asyncio.Queue()
        self._queues.add(queue)
        self._queue_meta[queue] = (user_id, team_ids)
        logger.debug(
            "SSE-подключение открыто",
            extra={"user_id": str(user_id), "teams": len(team_ids)},
        )
        return queue

    def disconnect(self, queue: asyncio.Queue[str | None]) -> None:
        """Удаляет SSE-подключение."""
        self._queues.discard(queue)
        self._queue_meta.pop(queue, None)

    def add_team_for_user(self, user_id: uuid.UUID, team_id: uuid.UUID) -> None:
        """Добавляет команду в снимок membership для всех подключений пользователя."""
        for _queue, (uid, teams) in list(self._queue_meta.items()):
            if uid == user_id:
                teams.add(team_id)

    def remove_team_for_user(self, user_id: uuid.UUID, team_id: uuid.UUID) -> None:
        """Убирает команду из снимок membership для всех подключений пользователя."""
        for _queue, (uid, teams) in list(self._queue_meta.items()):
            if uid == user_id:
                teams.discard(team_id)

    async def send_to_user(self, user_id: uuid.UUID, data: str) -> None:
        """Отправляет событие всем вкладкам пользователя."""
        for queue, (uid, _teams) in list(self._queue_meta.items()):
            if uid == user_id:
                await self._put(queue, data)

    async def send_to_team(
        self,
        team_id: uuid.UUID,
        data: str,
        *,
        exclude_user_id: uuid.UUID | None = None,
    ) -> None:
        """Отправляет событие всем подключённым участникам команды."""
        for queue, (uid, teams) in list(self._queue_meta.items()):
            if team_id not in teams:
                continue
            if exclude_user_id is not None and uid == exclude_user_id:
                continue
            await self._put(queue, data)

    async def _put(self, queue: asyncio.Queue[str | None], data: str) -> None:
        try:
            queue.put_nowait(data)
        except asyncio.QueueFull:
            logger.warning("SSE-очередь переполнена, событие пропущено")

    @property
    def connection_count(self) -> int:
        """Число открытых SSE-подключений (диагностика)."""
        return len(self._queues)


# Singleton на процесс API
connection_manager = ConnectionManager()
