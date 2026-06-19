"""Утилиты для работы с JWT-токенами (создание, декодирование, валидация).

Используется в аутентификации: access-токен — короткоживущий,
refresh-токен — долгоживущий и привязан к jti в Redis.
"""

import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import jwt

from app.core.config import get_settings
from app.core.errors import UnauthorizedError

logger = logging.getLogger(__name__)

# Строковые константы типов токена
ACCESS = "access"
REFRESH = "refresh"


@dataclass(frozen=True)
class TokenPayload:
    """Декодированное содержимое JWT-токена."""

    user_id: uuid.UUID
    jti: str
    token_type: str
    expires_at: datetime


def create_access_token(*, user_id: uuid.UUID) -> str:
    """Создаёт короткоживущий access-токен для пользователя."""
    settings = get_settings()
    now = datetime.now(tz=UTC)
    expires_at = now + timedelta(minutes=settings.access_token_ttl_minutes)
    payload = {
        "sub": str(user_id),
        "jti": uuid.uuid4().hex,
        "type": ACCESS,
        "exp": expires_at,
        "iat": now,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_refresh_token(*, user_id: uuid.UUID, jti: str) -> str:
    """Создаёт долгоживущий refresh-токен с заданным jti.

    jti должен быть сохранён в Redis для последующей валидации.
    """
    settings = get_settings()
    now = datetime.now(tz=UTC)
    expires_at = now + timedelta(days=settings.refresh_token_ttl_days)
    payload = {
        "sub": str(user_id),
        "jti": jti,
        "type": REFRESH,
        "exp": expires_at,
        "iat": now,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str, *, expected_type: str) -> TokenPayload:
    """Декодирует JWT и возвращает структурированный payload.

    Проверяет подпись, срок действия и тип токена.
    При любой ошибке бросает UnauthorizedError.
    """
    settings = get_settings()
    try:
        raw = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError as exc:
        logger.debug("Ошибка декодирования JWT", exc_info=exc)
        raise UnauthorizedError("Токен недействителен или истёк") from exc

    token_type = raw.get("type")
    if token_type != expected_type:
        raise UnauthorizedError(
            f"Ожидался токен типа «{expected_type}», получен «{token_type}»"
        )

    sub = raw.get("sub")
    jti = raw.get("jti")
    exp = raw.get("exp")

    if not sub or not jti or exp is None:
        raise UnauthorizedError("Токен содержит неполный payload")

    try:
        user_id = uuid.UUID(sub)
    except ValueError as exc:
        raise UnauthorizedError("Некорректный идентификатор пользователя в токене") from exc

    expires_at = datetime.fromtimestamp(exp, tz=UTC)

    return TokenPayload(
        user_id=user_id,
        jti=jti,
        token_type=token_type,
        expires_at=expires_at,
    )
