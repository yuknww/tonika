"""Юнит-тесты верификации Telegram initData (без БД, без I/O)."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
import urllib.parse

import pytest

from app.core.errors import UnauthorizedError
from app.core.telegram import TelegramUser, parse_bot_id_from_token, verify_init_data


def build_init_data(bot_token: str, user_dict: dict, auth_date: int) -> str:
    """Формирует корректный Telegram initData для тестов.

    Алгоритм совпадает с официальной документацией:
    data_check_string = sorted ключи кроме hash, разделённые "\n".
    secret_key = HMAC-SHA256("WebAppData", bot_token).
    hash = HMAC-SHA256(secret_key, data_check_string).
    """
    pairs: dict[str, str] = {
        "auth_date": str(auth_date),
        "user": json.dumps(user_dict),
    }
    data_check_string = "\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    computed_hash = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
    pairs["hash"] = computed_hash
    return urllib.parse.urlencode(pairs)


# ---------------------------------------------------------------------------
# Фикстуры
# ---------------------------------------------------------------------------

BOT_TOKEN = "123456789:AABBCCDDEEFFaabbccddeeff"
USER_DICT = {
    "id": 777000,
    "first_name": "Иван",
    "last_name": "Иванов",
    "username": "ivan",
    "photo_url": "https://t.me/photo.jpg",
}


def valid_init_data() -> str:
    """Возвращает корректный initData с текущим auth_date."""
    return build_init_data(BOT_TOKEN, USER_DICT, int(time.time()))


# ---------------------------------------------------------------------------
# Тесты
# ---------------------------------------------------------------------------


def test_valid_init_data_returns_telegram_user() -> None:
    """Корректный initData возвращает TelegramUser с правильными полями."""
    init_data = valid_init_data()
    result = verify_init_data(init_data, bot_token=BOT_TOKEN)

    assert isinstance(result, TelegramUser)
    assert result.telegram_id == str(USER_DICT["id"])
    assert result.display_name == f"{USER_DICT['first_name']} {USER_DICT['last_name']}"
    assert result.username == USER_DICT["username"]
    assert result.avatar_url == USER_DICT["photo_url"]


def test_tampered_hash_raises_unauthorized() -> None:
    """Подделанный hash вызывает UnauthorizedError."""
    init_data = valid_init_data()
    # Заменяем последний символ hash
    tampered = init_data[:-1] + ("0" if init_data[-1] != "0" else "1")

    with pytest.raises(UnauthorizedError):
        verify_init_data(tampered, bot_token=BOT_TOKEN)


def test_empty_bot_token_raises_unauthorized() -> None:
    """Пустой bot_token вызывает UnauthorizedError."""
    init_data = valid_init_data()

    with pytest.raises(UnauthorizedError):
        verify_init_data(init_data, bot_token="")


def test_expired_auth_date_raises_unauthorized() -> None:
    """Устаревший auth_date (старше max_age_seconds) вызывает UnauthorizedError."""
    old_auth_date = int(time.time()) - 100_000
    init_data = build_init_data(BOT_TOKEN, USER_DICT, old_auth_date)

    with pytest.raises(UnauthorizedError):
        verify_init_data(init_data, bot_token=BOT_TOKEN, max_age_seconds=10)


def build_widget_init_data(bot_token: str, fields: dict[str, str]) -> str:
    """Формирует корректный payload Login Widget для тестов."""
    pairs = dict(fields)
    data_check_string = "\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
    secret_key = hashlib.sha256(bot_token.encode()).digest()
    computed_hash = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
    pairs["hash"] = computed_hash
    return urllib.parse.urlencode(pairs)


WIDGET_FIELDS = {
    "id": str(USER_DICT["id"]),
    "first_name": USER_DICT["first_name"],
    "last_name": USER_DICT["last_name"],
    "username": USER_DICT["username"],
    "photo_url": USER_DICT["photo_url"],
    "auth_date": str(int(time.time())),
}


def valid_widget_init_data() -> str:
    """Возвращает корректный Login Widget payload с текущим auth_date."""
    return build_widget_init_data(BOT_TOKEN, WIDGET_FIELDS)


def test_valid_widget_init_data_returns_telegram_user() -> None:
    """Login Widget payload возвращает TelegramUser с правильными полями."""
    init_data = valid_widget_init_data()
    result = verify_init_data(init_data, bot_token=BOT_TOKEN)

    assert isinstance(result, TelegramUser)
    assert result.telegram_id == str(USER_DICT["id"])
    assert result.display_name == f"{USER_DICT['first_name']} {USER_DICT['last_name']}"
    assert result.username == USER_DICT["username"]
    assert result.avatar_url == USER_DICT["photo_url"]


def test_widget_first_name_only() -> None:
    """Login Widget без last_name — display_name из first_name."""
    fields = {
        "id": "888001",
        "first_name": "Анна",
        "auth_date": str(int(time.time())),
    }
    init_data = build_widget_init_data(BOT_TOKEN, fields)
    result = verify_init_data(init_data, bot_token=BOT_TOKEN)

    assert result.telegram_id == "888001"
    assert result.display_name == "Анна"
    assert result.username is None


def test_tampered_widget_hash_raises_unauthorized() -> None:
    """Подделанный hash Login Widget вызывает UnauthorizedError."""
    init_data = valid_widget_init_data()
    tampered = init_data[:-1] + ("0" if init_data[-1] != "0" else "1")

    with pytest.raises(UnauthorizedError):
        verify_init_data(tampered, bot_token=BOT_TOKEN)


def test_expired_widget_auth_date_raises_unauthorized() -> None:
    """Устаревший auth_date Login Widget вызывает UnauthorizedError."""
    fields = dict(WIDGET_FIELDS)
    fields["auth_date"] = str(int(time.time()) - 100_000)
    init_data = build_widget_init_data(BOT_TOKEN, fields)

    with pytest.raises(UnauthorizedError):
        verify_init_data(init_data, bot_token=BOT_TOKEN, max_age_seconds=10)


@pytest.mark.parametrize(
    ("token", "expected"),
    [
        ("123456789:AABBCCDDEEFFaabbccddeeff", 123456789),
        ("", None),
        ("invalid", None),
        ("abc:secret", None),
    ],
)
def test_parse_bot_id_from_token(token: str, expected: int | None) -> None:
    assert parse_bot_id_from_token(token) == expected
