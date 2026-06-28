"""Схемы real-time событий для SSE и Redis pub/sub."""

from __future__ import annotations

import uuid
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.realtime.types import RealtimeEventType


class RealtimeEvent(BaseModel):
    """Событие для in-app push: инвалидация кэша и тост на клиенте."""

    type: RealtimeEventType
    team_id: uuid.UUID
    title: str
    message: str | None = None
    href: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    actor_user_id: uuid.UUID | None = None


class RealtimeEnvelope(BaseModel):
    """Обёртка для Redis pub/sub с указанием получателя."""

    target_type: Literal["user", "team"]
    target_id: uuid.UUID
    event: RealtimeEvent
    exclude_user_id: uuid.UUID | None = None
