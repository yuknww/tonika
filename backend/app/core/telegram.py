"""Проверка подписи Telegram WebApp initData и Login Widget.

Чистый модуль без I/O. Алгоритмы верификации:
- WebApp: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
- Login Widget: https://core.telegram.org/widgets/login#checking-authorization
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

    Поддерживает WebApp initData (поле ``user`` в JSON) и Login Widget (плоские поля).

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

    if "user" in pairs:
        secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    elif "id" in pairs:
        secret_key = hashlib.sha256(bot_token.encode()).digest()
    else:
        raise UnauthorizedError("Отсутствуют данные пользователя Telegram")

    computed = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(computed, received_hash):
        raise UnauthorizedError("Неверная подпись Telegram")

    _validate_auth_date(pairs.get("auth_date"), max_age_seconds=max_age_seconds)

    if "user" in pairs:
        tg_user = _parse_webapp_user(pairs["user"])
    else:
        tg_user = _parse_widget_user(pairs)

    logger.info(
        "Telegram-пользователь прошёл верификацию",
        extra={"telegram_id": tg_user.telegram_id},
    )

    return tg_user


def _validate_auth_date(auth_date_raw: str | None, *, max_age_seconds: int) -> None:
    if auth_date_raw is None:
        return
    try:
        auth_date = int(auth_date_raw)
    except ValueError as exc:
        raise UnauthorizedError("Некорректное поле auth_date") from exc
    if (time.time() - auth_date) > max_age_seconds:
        raise UnauthorizedError("Данные Telegram устарели")


def _parse_webapp_user(user_raw: str) -> TelegramUser:
    try:
        user = json.loads(user_raw)
    except json.JSONDecodeError as exc:
        raise UnauthorizedError("Не удалось разобрать данные пользователя Telegram") from exc

    telegram_id = str(user["id"])
    display_name = _build_display_name(
        first_name=user.get("first_name", ""),
        last_name=user.get("last_name", ""),
        username=user.get("username"),
    )
    return TelegramUser(
        telegram_id=telegram_id,
        display_name=display_name,
        username=user.get("username"),
        avatar_url=user.get("photo_url"),
    )


def _parse_widget_user(pairs: dict[str, str]) -> TelegramUser:
    telegram_id_raw = pairs.get("id")
    if not telegram_id_raw:
        raise UnauthorizedError("Отсутствуют данные пользователя Telegram")

    display_name = _build_display_name(
        first_name=pairs.get("first_name", ""),
        last_name=pairs.get("last_name", ""),
        username=pairs.get("username"),
    )
    return TelegramUser(
        telegram_id=str(telegram_id_raw),
        display_name=display_name,
        username=pairs.get("username"),
        avatar_url=pairs.get("photo_url"),
    )


def _build_display_name(*, first_name: str, last_name: str | None, username: str | None) -> str:
    if last_name:
        full_name = f"{first_name} {last_name}".strip()
    else:
        full_name = first_name.strip()
    return full_name or username or "Пользователь"


def parse_bot_id_from_token(bot_token: str) -> int | None:
    """Извлекает публичный numeric bot_id из `TELEGRAM_BOT_TOKEN` (`{bot_id}:{secret}`)."""
    if not bot_token or ":" not in bot_token:
        return None
    prefix = bot_token.split(":", 1)[0]
    return int(prefix) if prefix.isdigit() else None
