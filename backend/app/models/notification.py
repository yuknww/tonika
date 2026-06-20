"""Модели уведомлений: каналы команды, личные настройки и журнал отправок."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin
from app.models.enums import NotificationChannelType, NotificationPreferenceKind

_CHANNEL_TYPES = ", ".join(f"'{t}'" for t in NotificationChannelType)
_PREF_KINDS = ", ".join(f"'{k}'" for k in NotificationPreferenceKind)


class NotificationChannel(UUIDPrimaryKeyMixin, Base):
    """Канал команды для объявлений (групповой Telegram-чат и т.п.)."""

    __tablename__ = "notification_channels"
    __table_args__ = (
        CheckConstraint(f"type IN ({_CHANNEL_TYPES})", name="type"),
        Index("ix_notification_channels_team_id", "team_id"),
    )

    team_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    target: Mapped[str] = mapped_column(String(255), nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class NotificationPreference(UUIDPrimaryKeyMixin, Base):
    """Личные настройки уведомлений участника (опц. в контексте команды)."""

    __tablename__ = "notification_preferences"
    __table_args__ = (
        UniqueConstraint("user_id", "team_id", "kind", name="user_team_kind"),
        CheckConstraint(f"kind IN ({_PREF_KINDS})", name="kind"),
        Index("ix_notification_preferences_user_id", "user_id"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    # NULL = настройка применяется глобально (для всех команд).
    team_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), nullable=True
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    via_email: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    via_telegram: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class NotificationLog(UUIDPrimaryKeyMixin, Base):
    """Журнал отправленных уведомлений — для идемпотентности напоминаний.

    Запись с фиксированным набором (kind, event_id, target_user_id) не дублируется,
    поэтому планировщик не отправит одно и то же напоминание дважды.
    """

    __tablename__ = "notification_log"
    __table_args__ = (
        UniqueConstraint("kind", "event_id", "target_user_id", name="kind_event_user"),
        Index("ix_notification_log_event_id", "event_id"),
    )

    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    event_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("events.id", ondelete="CASCADE"), nullable=True
    )
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True
    )
    sent_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
