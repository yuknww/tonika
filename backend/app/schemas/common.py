"""Общие схемы ответов, не привязанные к домену: health-check и «задача поставлена в очередь».

Нужны, чтобы у каждого эндпоинта был `response_model` — голых словарей API не отдаёт.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class HealthRead(BaseModel):
    """Проверка живости приложения."""

    status: Literal["ok"] = "ok"


class HealthDbRead(HealthRead):
    """Проверка живости с успешным обращением к базе данных."""

    db: Literal["ok"] = "ok"


class QueuedRead(BaseModel):
    """Подтверждение, что задача (уведомление, напоминание) поставлена в очередь воркера."""

    status: Literal["queued"] = "queued"
