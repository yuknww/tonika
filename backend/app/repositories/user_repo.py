"""Репозиторий пользователей, способов входа и подписок."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import SubscriptionPlan
from app.models.user import AuthIdentity, Subscription, User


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
