"""Проверка подписи Telegram WebApp initData и Login Widget.

Чистый модуль без I/O. Алгоритм верификации описан в официальной документации:
https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
"""

import hashlib
import hmac
import json
import logging
import time
from dataclasses import dataclass
from urllib.parse import parse_qsl

from app.core.errors import UnauthorizedError

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class TelegramUser:
    """Проверенные данные пользователя из Telegram."""

    telegram_id: str
    display_name: str
    username: str | None
    avatar_url: str | None


def verify_init_data(
    init_data: str,
    *,
    bot_token: str,
    max_age_seconds: int = 86400,
) -> TelegramUser:
    """Проверяет подпись Telegram initData и возвращает данные пользователя.

    Никогда не логирует init_data или bot_token.

    Raises:
        UnauthorizedError: если подпись неверна, данные устарели или отсутствуют обязательные поля.
    """
    if not bot_token:
        raise UnauthorizedError("Telegram-вход не настроен")

    pairs = dict(parse_qsl(init_data, strict_parsing=False))

    if "hash" not in pairs:
        raise UnauthorizedError("Отсутствует подпись Telegram (hash)")

    received_hash = pairs.pop("hash")

    data_check_string = "\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))

    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    computed = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(computed, received_hash):
        raise UnauthorizedError("Неверная подпись Telegram")

    auth_date_raw = pairs.get("auth_date")
    if auth_date_raw is not None:
        try:
            auth_date = int(auth_date_raw)
        except ValueError as exc:
            raise UnauthorizedError("Некорректное поле auth_date") from exc
        if (time.time() - auth_date) > max_age_seconds:
            raise UnauthorizedError("Данные Telegram устарели")

    user_raw = pairs.get("user")
    if not user_raw:
        raise UnauthorizedError("Отсутствуют данные пользователя Telegram")

    try:
        user = json.loads(user_raw)
    except json.JSONDecodeError as exc:
        raise UnauthorizedError("Не удалось разобрать данные пользователя Telegram") from exc

    telegram_id = str(user["id"])

    first_name: str = user.get("first_name", "")
    last_name: str = user.get("last_name", "")
    if last_name:
        full_name = f"{first_name} {last_name}".strip()
    else:
        full_name = first_name.strip()

    display_name = full_name or user.get("username") or "Пользователь"
    username: str | None = user.get("username")
    avatar_url: str | None = user.get("photo_url")

    logger.info("Telegram-пользователь прошёл верификацию", extra={"telegram_id": telegram_id})

    return TelegramUser(
        telegram_id=telegram_id,
        display_name=display_name,
        username=username,
        avatar_url=avatar_url,
    )
