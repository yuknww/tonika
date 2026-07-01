"""Репозиторий пользователей, способов входа и подписок."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import AuthProvider, SubscriptionPlan
from app.models.user import AuthIdentity, Subscription, User


async def count_demo_users(db: AsyncSession) -> int:
    """Возвращает число живых демо-гостей (для потолка анти-абуза демо-входа)."""
    result = await db.execute(select(func.count()).select_from(User).where(User.is_demo.is_(True)))
    return int(result.scalar_one())


async def get_by_id(db: AsyncSession, *, user_id: uuid.UUID) -> User | None:
    """Возвращает пользователя по идентификатору."""
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()


async def get_identity(
    db: AsyncSession,
    *,
    provider: str,
    identifier: str,
) -> AuthIdentity | None:
    """Возвращает способ входа по провайдеру и внешнему идентификатору."""
    result = await db.execute(
        select(AuthIdentity).where(
            AuthIdentity.provider == provider,
            AuthIdentity.identifier == identifier,
        )
    )
    return result.scalar_one_or_none()


async def create_user_with_identity(
    db: AsyncSession,
    *,
    display_name: str,
    avatar_url: str | None,
    provider: str,
    identifier: str,
) -> User:
    """Создаёт пользователя и связанный способ входа с подтверждённым verified_at."""
    user = User(display_name=display_name, avatar_url=avatar_url)
    db.add(user)
    await db.flush()

    identity = AuthIdentity(
        user_id=user.id,
        provider=provider,
        identifier=identifier,
        verified_at=datetime.now(UTC),
    )
    db.add(identity)
    await db.flush()
    return user


async def get_telegram_identity(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
) -> AuthIdentity | None:
    """Возвращает telegram-идентичность пользователя (для ЛС бота)."""
    result = await db.execute(
        select(AuthIdentity).where(
            AuthIdentity.user_id == user_id,
            AuthIdentity.provider == AuthProvider.TELEGRAM,
        )
    )
    return result.scalar_one_or_none()


async def set_bot_started(
    db: AsyncSession,
    *,
    identifier: str,
) -> AuthIdentity | None:
    """Помечает, что пользователь нажал Start у бота (telegram identifier).

    Возвращает обновлённую идентичность или None, если она не найдена.
    """
    identity = await get_identity(db, provider=AuthProvider.TELEGRAM, identifier=identifier)
    if identity is None:
        return None
    identity.bot_started_at = datetime.now(UTC)
    await db.flush()
    return identity


async def get_subscription_by_owner(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
) -> Subscription | None:
    """Возвращает подписку владельца аккаунта."""
    result = await db.execute(
        select(Subscription).where(Subscription.owner_user_id == owner_user_id)
    )
    return result.scalar_one_or_none()


async def create_subscription(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
    plan: str = SubscriptionPlan.FREE,
) -> Subscription:
    """Создаёт подписку для владельца аккаунта."""
    subscription = Subscription(owner_user_id=owner_user_id, plan=plan)
    db.add(subscription)
    await db.flush()
    return subscription
