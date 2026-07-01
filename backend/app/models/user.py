"""Модели идентичности: пользователь, способы входа, подписка."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import AuthProvider, SubscriptionPlan, SubscriptionStatus


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Глобальный аккаунт человека. Не привязан к одной команде."""

    __tablename__ = "users"

    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # Одноразовый демо-гость: создаётся при /auth/demo-login, удаляется по TTL.
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")


class AuthIdentity(UUIDPrimaryKeyMixin, Base):
    """Способ входа пользователя. В MVP только Telegram."""

    __tablename__ = "auth_identities"
    __table_args__ = (
        UniqueConstraint("provider", "identifier", name="provider_identifier"),
        CheckConstraint(
            f"provider IN ('{AuthProvider.TELEGRAM}', '{AuthProvider.EMAIL}')",
            name="provider",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    identifier: Mapped[str] = mapped_column(String(255), nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Момент, когда пользователь нажал Start у бота (для telegram = можно писать в ЛС).
    bot_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Subscription(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Тариф владельца аккаунта. Команда наследует план владельца."""

    __tablename__ = "subscriptions"
    __table_args__ = (
        UniqueConstraint("owner_user_id", name="owner_user_id"),
        CheckConstraint(
            f"plan IN ('{SubscriptionPlan.FREE}', '{SubscriptionPlan.TEAM}', "
            f"'{SubscriptionPlan.PRO}')",
            name="plan",
        ),
        CheckConstraint(
            f"status IN ('{SubscriptionStatus.ACTIVE}', '{SubscriptionStatus.PAST_DUE}', "
            f"'{SubscriptionStatus.CANCELED}')",
            name="status",
        ),
    )

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    plan: Mapped[str] = mapped_column(String(20), nullable=False, default=SubscriptionPlan.FREE)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=SubscriptionStatus.ACTIVE
    )
    valid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
