"""SSE-поток real-time событий для авторизованного пользователя."""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse

from app.api.deps import DbSession
from app.core.errors import UnauthorizedError
from app.core.security import ACCESS, decode_token
from app.models.user import User
from app.realtime.connections import connection_manager
from app.repositories import me_repo, user_repo

logger = logging.getLogger(__name__)

router = APIRouter(tags=["realtime"])

_HEARTBEAT_SECONDS = 30


async def _resolve_sse_user(
    db: DbSession,
    request: Request,
    token: str | None = Query(default=None, description="Access JWT для EventSource"),
) -> tuple[User, set[uuid.UUID]]:
    """Валидирует access-токен (query или Authorization) и возвращает пользователя."""
    auth_header = request.headers.get("Authorization")
    raw_token = token
    if raw_token is None and auth_header and auth_header.lower().startswith("bearer "):
        raw_token = auth_header[7:].strip()

    if not raw_token:
        raise UnauthorizedError("Требуется access-токен")

    payload = decode_token(raw_token, expected_type=ACCESS)
    user = await user_repo.get_by_id(db, user_id=payload.user_id)
    if user is None:
        raise UnauthorizedError("Пользователь не найден")

    memberships = await me_repo.list_active_memberships_with_team(db, user_id=user.id)
    team_ids = {m.team_id for m, _team in memberships}
    return user, team_ids


async def _event_stream(
    *,
    user_id: uuid.UUID,
    team_ids: set[uuid.UUID],
    request: Request,
) -> AsyncGenerator[str, None]:
    """Генератор SSE-событий для одного подключения."""
    queue = connection_manager.connect(user_id=user_id, team_ids=team_ids)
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
async def me_events_stream(
    request: Request,
    auth: tuple[User, set[uuid.UUID]] = Depends(_resolve_sse_user),
) -> StreamingResponse:
    """SSE-поток in-app событий: назначения, роли, доступ и др.

    EventSource не передаёт Authorization — токен передаётся query-параметром.
    При истечении токена клиент переподключается с обновлённым access-токеном.
    """
    user, team_ids = auth

    return StreamingResponse(
        _event_stream(user_id=user.id, team_ids=team_ids, request=request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
