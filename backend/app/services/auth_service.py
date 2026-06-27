"""Сервис аутентификации: вход через Telegram, ротация токенов, профиль пользователя."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.constants import (
    DEV_LOGIN_DEFAULT_DISPLAY_NAME,
    DEV_LOGIN_DEFAULT_TELEGRAM_ID,
)
from app.core.errors import NotFoundError, UnauthorizedError
from app.core.security import (
    REFRESH,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.core.telegram import verify_init_data
from app.db.redis import delete_refresh_jti, get_refresh_user_id, save_refresh_jti
from app.models.enums import AuthProvider
from app.models.user import User
from app.repositories import team_repo, user_repo
from app.schemas.auth import UserUpdate

logger = logging.getLogger(__name__)


@dataclass
class IssuedAuth:
    """Результат успешной аутентификации: пара токенов и пользователь."""

    access_token: str
    refresh_token: str
    user: User


@dataclass
class MembershipBriefData:
    """Краткая информация о членстве для списка команд пользователя."""

    team_id: uuid.UUID
    team_name: str
    access_level: str
    access_level_changed_at: datetime | None = None


@dataclass
class MeData:
    """Данные текущего пользователя с его командами."""

    user: User
    memberships: list[MembershipBriefData]


class AuthService:
    """Бизнес-логика аутентификации и управления профилем."""

    def __init__(self, db: AsyncSession, redis: Redis) -> None:
        self._db = db
        self._redis = redis

    async def login_via_telegram(self, *, init_data: str) -> IssuedAuth:
        """Вход через Telegram WebApp initData.

        Если пользователь новый — создаётся аккаунт. Возвращает пару токенов.
        """
        settings = get_settings()
        tg = verify_init_data(init_data, bot_token=settings.telegram_bot_token)

        identity = await user_repo.get_identity(
            self._db,
            provider=AuthProvider.TELEGRAM,
            identifier=tg.telegram_id,
        )

        is_new = identity is None
        if identity is None:
            user = await user_repo.create_user_with_identity(
                self._db,
                display_name=tg.display_name,
                avatar_url=tg.avatar_url,
                provider=AuthProvider.TELEGRAM,
                identifier=tg.telegram_id,
            )
        else:
            fetched = await user_repo.get_by_id(self._db, user_id=identity.user_id)
            if fetched is None:
                raise UnauthorizedError("Пользователь не найден")
            user = fetched

        issued = await self._issue_tokens(user)

        await self._db.commit()
        if is_new:
            await self._db.refresh(user)

        logger.info(
            "Вход пользователя",
            extra={"user_id": str(user.id), "is_new": is_new},
        )
        return issued

    async def dev_login(
        self,
        *,
        telegram_id: str | None = None,
        display_name: str | None = None,
    ) -> IssuedAuth:
        """Вход без Telegram для локальной разработки (только окружение dev).

        Находит/создаёт telegram-идентичность и пользователя как обычный вход,
        но БЕЗ проверки подписи. По умолчанию — главный демо-пользователь seed'а.

        Raises:
            NotFoundError: окружение не `dev` (эндпоинт скрыт в staging/prod).
        """
        settings = get_settings()
        if settings.environment != "dev":
            raise NotFoundError("Ресурс не найден")

        identifier = telegram_id or DEV_LOGIN_DEFAULT_TELEGRAM_ID
        name = display_name or DEV_LOGIN_DEFAULT_DISPLAY_NAME

        identity = await user_repo.get_identity(
            self._db,
            provider=AuthProvider.TELEGRAM,
            identifier=identifier,
        )

        is_new = identity is None
        if identity is None:
            user = await user_repo.create_user_with_identity(
                self._db,
                display_name=name,
                avatar_url=None,
                provider=AuthProvider.TELEGRAM,
                identifier=identifier,
            )
        else:
            fetched = await user_repo.get_by_id(self._db, user_id=identity.user_id)
            if fetched is None:
                raise UnauthorizedError("Пользователь не найден")
            user = fetched

        issued = await self._issue_tokens(user)

        await self._db.commit()
        if is_new:
            await self._db.refresh(user)

        # WARNING: обход проверки Telegram — ожидаемое отклонение, видимое в логах dev.
        logger.warning(
            "Dev-вход без проверки Telegram",
            extra={"user_id": str(user.id), "telegram_id": identifier, "is_new": is_new},
        )
        return issued

    async def refresh(self, *, refresh_token: str) -> IssuedAuth:
        """Ротация refresh-токена: старый отзывается, выдаётся новая пара.

        Raises:
            UnauthorizedError: токен истёк, отозван или некорректен.
        """
        payload = decode_token(refresh_token, expected_type=REFRESH)

        stored_uid = await get_refresh_user_id(self._redis, jti=payload.jti)
        if stored_uid is None:
            raise UnauthorizedError("Refresh-токен отозван или истёк")

        await delete_refresh_jti(self._redis, jti=payload.jti)

        user = await user_repo.get_by_id(self._db, user_id=payload.user_id)
        if user is None:
            raise UnauthorizedError("Пользователь не найден")

        issued = await self._issue_tokens(user)
        await self._db.commit()
        return issued

    async def logout(self, *, refresh_token: str) -> None:
        """Отзыв refresh-токена. При некорректном токене — молча завершается."""
        try:
            payload = decode_token(refresh_token, expected_type=REFRESH)
        except UnauthorizedError:
            return
        await delete_refresh_jti(self._redis, jti=payload.jti)

    async def get_me(self, *, user: User) -> MeData:
        """Возвращает текущего пользователя и список его команд."""
        rows = await team_repo.list_for_user(self._db, user_id=user.id)
        memberships = [
            MembershipBriefData(
                team_id=team.id,
                team_name=team.name,
                access_level=access_level,
                access_level_changed_at=changed_at,
            )
            for team, access_level, changed_at in rows
        ]
        return MeData(user=user, memberships=memberships)

    async def update_profile(self, *, user: User, payload: UserUpdate) -> User:
        """Частичное обновление профиля: display_name и/или avatar_url."""
        if payload.display_name is not None:
            user.display_name = payload.display_name
        if payload.avatar_url is not None:
            user.avatar_url = payload.avatar_url

        self._db.add(user)
        await self._db.commit()
        await self._db.refresh(user)
        return user

    async def _issue_tokens(self, user: User) -> IssuedAuth:
        """Выпускает пару токенов и сохраняет jti refresh-токена в Redis."""
        settings = get_settings()
        jti = uuid.uuid4().hex
        access = create_access_token(user_id=user.id)
        refresh = create_refresh_token(user_id=user.id, jti=jti)
        ttl = settings.refresh_token_ttl_days * 86400
        await save_refresh_jti(self._redis, jti=jti, user_id=user.id, ttl_seconds=ttl)
        return IssuedAuth(access_token=access, refresh_token=refresh, user=user)
