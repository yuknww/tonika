"""Тесты доменных исключений и единого формата ошибок (`app.core.errors`)."""

from __future__ import annotations

import pytest

from app.core.errors import (
    ConflictError,
    DomainError,
    LimitReachedError,
    NotFoundError,
    PermissionDeniedError,
    UnauthorizedError,
    error_payload,
)


def test_domain_error_defaults() -> None:
    """Базовое исключение имеет код `error` и статус 400 по умолчанию."""
    error = DomainError("что-то пошло не так")

    assert error.code == "error"
    assert error.status_code == 400
    assert error.message == "что-то пошло не так"
    assert error.details is None


def test_domain_error_stores_message_and_details() -> None:
    """Сообщение и детали сохраняются и доступны как атрибуты."""
    details = {"field": "email"}

    error = DomainError("неверные данные", details=details)

    assert error.message == "неверные данные"
    assert error.details == details
    assert str(error) == "неверные данные"


@pytest.mark.parametrize(
    ("exc_class", "expected_code", "expected_status"),
    [
        (NotFoundError, "not_found", 404),
        (PermissionDeniedError, "forbidden", 403),
        (UnauthorizedError, "unauthorized", 401),
        (ConflictError, "conflict", 409),
        (LimitReachedError, "limit_reached", 409),
    ],
)
def test_domain_subclasses_have_expected_code_and_status(
    exc_class: type[DomainError], expected_code: str, expected_status: int
) -> None:
    """Каждое доменное исключение объявляет правильные `code` и `status_code`."""
    error = exc_class("сообщение")

    assert error.code == expected_code
    assert error.status_code == expected_status


def test_except_domain_error_catches_not_found_subclass() -> None:
    """Блок `except DomainError` перехватывает конкретный подкласс `NotFoundError`."""
    caught: DomainError | None = None
    try:
        raise NotFoundError("нет")
    except DomainError as error:
        caught = error

    assert caught is not None
    assert isinstance(caught, NotFoundError)
    assert caught.code == "not_found"
    assert caught.message == "нет"


def test_error_payload_without_details_keeps_none() -> None:
    """`error_payload` без деталей формирует структуру с `details=None`."""
    payload = error_payload("not_found", "Ресурс не найден")

    assert payload == {
        "error": {"code": "not_found", "message": "Ресурс не найден", "details": None}
    }


def test_error_payload_with_details_includes_them() -> None:
    """`error_payload` с деталями прокидывает их в тело ошибки."""
    details = {"limit": 5, "current": 5}

    payload = error_payload("limit_reached", "Достигнут лимит", details)

    assert payload == {
        "error": {
            "code": "limit_reached",
            "message": "Достигнут лимит",
            "details": {"limit": 5, "current": 5},
        }
    }
