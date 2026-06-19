"""Юнит-тесты создания и декодирования JWT-токенов (без БД, без I/O)."""

from __future__ import annotations

import uuid

import pytest

from app.core.errors import UnauthorizedError
from app.core.security import (
    ACCESS,
    REFRESH,
    create_access_token,
    create_refresh_token,
    decode_token,
)


def test_access_token_roundtrip() -> None:
    """create_access_token + decode_token(ACCESS) возвращает правильный user_id."""
    user_id = uuid.uuid4()
    token = create_access_token(user_id=user_id)
    payload = decode_token(token, expected_type=ACCESS)

    assert payload.user_id == user_id
    assert payload.token_type == ACCESS


def test_access_token_wrong_type_raises_unauthorized() -> None:
    """decode_token с expected_type=REFRESH для access-токена вызывает UnauthorizedError."""
    token = create_access_token(user_id=uuid.uuid4())

    with pytest.raises(UnauthorizedError):
        decode_token(token, expected_type=REFRESH)


def test_refresh_token_roundtrip() -> None:
    """create_refresh_token + decode_token(REFRESH) возвращает правильный jti."""
    user_id = uuid.uuid4()
    jti = "test-jti-value"
    token = create_refresh_token(user_id=user_id, jti=jti)
    payload = decode_token(token, expected_type=REFRESH)

    assert payload.user_id == user_id
    assert payload.jti == jti
    assert payload.token_type == REFRESH


def test_broken_token_raises_unauthorized() -> None:
    """Некорректный токен «abc» вызывает UnauthorizedError."""
    with pytest.raises(UnauthorizedError):
        decode_token("abc", expected_type=ACCESS)


def test_refresh_token_wrong_type_raises_unauthorized() -> None:
    """decode_token с expected_type=ACCESS для refresh-токена вызывает UnauthorizedError."""
    token = create_refresh_token(user_id=uuid.uuid4(), jti="x")

    with pytest.raises(UnauthorizedError):
        decode_token(token, expected_type=ACCESS)
