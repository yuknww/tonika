"""Доменные исключения и единый формат ошибок API.

См. `docs/architecture/api.md` (раздел «Формат ошибки») и правило api-conventions.
Каждое доменное исключение маппится на HTTP-код централизованно в `main.py`.
"""

from __future__ import annotations

from typing import Any


class DomainError(Exception):
    """Базовое доменное исключение приложения.

    Атрибуты:
        code: машинный код ошибки (например, `forbidden`).
        message: человекочитаемое сообщение (на русском, доходит до пользователя).
        status_code: соответствующий HTTP-статус.
        details: необязательные детали для клиента.
    """

    code: str = "error"
    status_code: int = 400

    def __init__(self, message: str, *, details: Any | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class NotFoundError(DomainError):
    """Запрашиваемый ресурс не найден."""

    code = "not_found"
    status_code = 404


class PermissionDeniedError(DomainError):
    """Недостаточно прав для действия."""

    code = "forbidden"
    status_code = 403


class UnauthorizedError(DomainError):
    """Не аутентифицирован или невалидный токен."""

    code = "unauthorized"
    status_code = 401


class ValidationError(DomainError):
    """Некорректные данные запроса (доменная валидация)."""

    code = "validation_error"
    status_code = 422


class ConflictError(DomainError):
    """Конфликт состояния (например, нарушение уникальности)."""

    code = "conflict"
    status_code = 409


class LimitReachedError(DomainError):
    """Достигнут тарифный лимит (в MVP не используется при выключенном enforcement)."""

    code = "limit_reached"
    status_code = 409


class RateLimitedError(DomainError):
    """Слишком много запросов (троттлинг)."""

    code = "rate_limited"
    status_code = 429


def error_payload(code: str, message: str, details: Any | None = None) -> dict[str, Any]:
    """Формирует единое тело ошибки API."""
    return {"error": {"code": code, "message": message, "details": details}}
