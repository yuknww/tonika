"""SSE-поток real-time событий для авторизованного пользователя."""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.api.deps import SseUser
from app.realtime.connections import connection_manager

logger = logging.getLogger(__name__)

router = APIRouter(tags=["realtime"])

_HEARTBEAT_SECONDS = 30


async def _event_stream(
    *,
    user_id: uuid.UUID,
    team_ids: frozenset[uuid.UUID],
    request: Request,
) -> AsyncGenerator[str, None]:
    """Генератор SSE-событий для одного подключения."""
    queue = connection_manager.connect(user_id=user_id, team_ids=set(team_ids))
    try:
        yield ": connected\n\n"
        while True:
            if await request.is_disconnected():
                break
            try:
                message = await asyncio.wait_for(queue.get(), timeout=_HEARTBEAT_SECONDS)
            except TimeoutError:
                yield ": ping\n\n"
                continue
            if message is None:
                break
            yield f"data: {message}\n\n"
    finally:
        connection_manager.disconnect(queue)
        logger.debug("SSE-подключение закрыто", extra={"user_id": str(user_id)})


@router.get("/me/events/stream")
async def me_events_stream(request: Request, identity: SseUser) -> StreamingResponse:
    """SSE-поток in-app событий: назначения, роли, доступ и др.

    EventSource не передаёт Authorization — токен передаётся query-параметром.
    При истечении токена клиент переподключается с обновлённым access-токеном.
    """
    return StreamingResponse(
        _event_stream(user_id=identity.user.id, team_ids=identity.team_ids, request=request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
