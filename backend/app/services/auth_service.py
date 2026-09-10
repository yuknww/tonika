"""Сервис аутентификации: вход через Telegram, ротация токенов, профиль пользователя.

Наружу отдаёт только Pydantic-схемы `app.schemas.auth`; пара токенов собирается здесь
после commit, чтобы роутеру не приходилось знать про ORM-модель пользователя.
"""

from __future__ import annotations

import logging
import uuid

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin import is_platform_admin_identifier
from app.core.config import Settings, get_settings
from app.core.constants import (
    DEV_LOGIN_DEFAULT_DISPLAY_NAME,
    DEV_LOGIN_DEFAULT_TELEGRAM_ID,
)
from app.core.errors import NotFoundError, RateLimitedError, UnauthorizedError
from app.core.security import (
    REFRESH,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.core.telegram import parse_bot_id_from_token, verify_init_data
from app.db.redis import delete_refresh_jti, get_refresh_user_id, save_refresh_jti
from app.demo import create_demo_environment
from app.models.enums import AuthProvider
from app.models.user import User
from app.repositories import team_repo, user_repo
from app.schemas.auth import (
    MembershipBrief,
    MeRead,
    TelegramConfigRead,
    TokenPair,
    UserRead,
    UserUpdate,
)

logger = logging.getLogger(__name__)


class AuthService:
    """Бизнес-логика аутентификации и управления профилем."""

    def __init__(self, db: AsyncSession, redis: Redis) -> None:
        self._db = db
        self._redis = redis

    async def login_via_telegram(self, *, init_data: str) -> TokenPair:
        """Вход через Telegram WebApp initData.

        Если пользователь новый — создаётся аккаунт. Возвращает пару токенов.
        """
        settings = get_settings()
        tg = verify_init_data(init_data, bot_token=settings.telegram_bot_token)

        user, is_new = await self._find_or_create_telegram_user(
            identifier=tg.telegram_id,
            display_name=tg.display_name,
            avatar_url=tg.avatar_url,
        )
        access, refresh = await self._issue_tokens(user)

        await self._db.commit()
        if is_new:
            await self._db.refresh(user)

        logger.info(
            "Вход пользователя",
            extra={"user_id": str(user.id), "is_new": is_new},
        )
        return _token_pair(user, access=access, refresh=refresh)

    async def dev_login(
        self,
        *,
        telegram_id: str | None = None,
        display_name: str | None = None,
    ) -> TokenPair:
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
        user, is_new = await self._find_or_create_telegram_user(
            identifier=identifier,
            display_name=display_name or DEV_LOGIN_DEFAULT_DISPLAY_NAME,
            avatar_url=None,
        )
        access, refresh = await self._issue_tokens(user)

        await self._db.commit()
        if is_new:
            await self._db.refresh(user)

        # WARNING: обход проверки Telegram — ожидаемое отклонение, видимое в логах dev.
        logger.warning(
            "Dev-вход без проверки Telegram",
            extra={"user_id": str(user.id), "telegram_id": identifier, "is_new": is_new},
        )
        return _token_pair(user, access=access, refresh=refresh)

    async def demo_login(self, *, client_ip: str | None = None) -> TokenPair:
        """Демо-вход без Telegram: создаёт одноразового гостя с персональной демо-командой.

        Доступен только при включённом `demo_enabled`, независимо от окружения. Иначе
        эндпоинт скрыт (404). Гость становится владельцем демо-команды. Защищён от абуза:
        лимит запросов с одного IP в час и общий потолок числа живых демо-гостей.

        Raises:
            NotFoundError: демо-доступ выключен настройкой.
            RateLimitedError: превышен лимит по IP или общий потолок демо-гостей.
        """
        settings = get_settings()
        if not settings.demo_enabled:
            raise NotFoundError("Ресурс не найден")

        await self._enforce_demo_rate_limit(settings, client_ip=client_ip)

        active = await user_repo.count_demo_users(self._db)
        if active >= settings.demo_max_active:
            raise RateLimitedError("Демо временно недоступно, попробуйте позже.")

        owner = await create_demo_environment(self._db)
        access, refresh = await self._issue_tokens(owner)
        await self._db.commit()
        await self._db.refresh(owner)

        logger.info("Демо-вход гостя", extra={"user_id": str(owner.id)})
        return _token_pair(owner, access=access, refresh=refresh)

    async def refresh(self, *, refresh_token: str) -> TokenPair:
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

        access, refresh = await self._issue_tokens(user)
        await self._db.commit()
        return _token_pair(user, access=access, refresh=refresh)

    async def logout(self, *, refresh_token: str) -> None:
        """Отзыв refresh-токена. При некорректном токене — молча завершается."""
        try:
            payload = decode_token(refresh_token, expected_type=REFRESH)
        except UnauthorizedError:
            return
        await delete_refresh_jti(self._redis, jti=payload.jti)

    async def get_me(self, *, user: User) -> MeRead:
        """Возвращает текущего пользователя, его команды и признак платформенного админа."""
        rows = await team_repo.list_for_user(self._db, user_id=user.id)
        memberships = [
            MembershipBrief(
                team_id=team.id,
                team_name=team.name,
                access_level=access_level,
                access_level_changed_at=changed_at,
            )
            for team, access_level, changed_at in rows
        ]
        identity = await user_repo.get_telegram_identity(self._db, user_id=user.id)
        is_admin = is_platform_admin_identifier(identity.identifier if identity else None)
        return MeRead(
            user=UserRead.model_validate(user),
            memberships=memberships,
            is_platform_admin=is_admin,
        )

    async def update_profile(self, *, user: User, payload: UserUpdate) -> UserRead:
        """Частичное обновление профиля: display_name и/или avatar_url."""
        if payload.display_name is not None:
            user.display_name = payload.display_name
        if payload.avatar_url is not None:
            user.avatar_url = payload.avatar_url

        self._db.add(user)
        await self._db.commit()
        await self._db.refresh(user)
        return UserRead.model_validate(user)

    async def _find_or_create_telegram_user(
        self,
        *,
        identifier: str,
        display_name: str,
        avatar_url: str | None,
    ) -> tuple[User, bool]:
        """Находит пользователя по telegram-идентичности или создаёт нового.

        Returns:
            Пользователь и флаг «создан только что» (ему нужен `refresh` после commit).

        Raises:
            UnauthorizedError: идентичность есть, а пользователя нет (повреждённые данные).
        """
        identity = await user_repo.get_identity(
            self._db,
            provider=AuthProvider.TELEGRAM,
            identifier=identifier,
        )
        if identity is None:
            user = await user_repo.create_user_with_identity(
                self._db,
                display_name=display_name,
                avatar_url=avatar_url,
                provider=AuthProvider.TELEGRAM,
                identifier=identifier,
            )
            return user, True

        existing = await user_repo.get_by_id(self._db, user_id=identity.user_id)
        if existing is None:
            raise UnauthorizedError("Пользователь не найден")
        return existing, False

    async def _enforce_demo_rate_limit(self, settings: Settings, *, client_ip: str | None) -> None:
        """Троттлинг демо-входа по IP (Redis-счётчик со скользящим окном в час)."""
        if not client_ip:
            return
        key = f"demo:rl:{client_ip}"
        count = await self._redis.incr(key)
        if count == 1:
            await self._redis.expire(key, 3600)
        if count > settings.demo_rate_per_hour:
            raise RateLimitedError("Слишком часто. Попробуйте позже.")

    async def _issue_tokens(self, user: User) -> tuple[str, str]:
        """Выпускает access/refresh и сохраняет jti refresh-токена в Redis."""
        settings = get_settings()
        jti = uuid.uuid4().hex
        access = create_access_token(user_id=user.id)
        refresh = create_refresh_token(user_id=user.id, jti=jti)
        ttl = settings.refresh_token_ttl_days * 86400
        await save_refresh_jti(self._redis, jti=jti, user_id=user.id, ttl_seconds=ttl)
        return access, refresh


def _token_pair(user: User, *, access: str, refresh: str) -> TokenPair:
    """Собирает ответ входа. Вызывать после commit: пользователь должен быть загружен."""
    return TokenPair(
        access_token=access,
        refresh_token=refresh,
        user=UserRead.model_validate(user),
    )


def telegram_config() -> TelegramConfigRead:
    """Публичная конфигурация входа: username и id бота, доступность демо.

    Функция модуля, а не метод сервиса: читает только настройки, поэтому публичному
    эндпоинту не нужно ради неё открывать сессию БД и поднимать клиент Redis.
    """
    settings = get_settings()
    username = settings.telegram_bot_username.strip()
    return TelegramConfigRead(
        bot_username=username or None,
        bot_id=parse_bot_id_from_token(settings.telegram_bot_token),
        demo_enabled=settings.demo_enabled,
    )
