"""Модели событий: серия, событие, назначения участников и их функции."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin
from app.models.enums import EventAssignmentStatus

_ASSIGNMENT_STATUSES = ", ".join(f"'{status}'" for status in EventAssignmentStatus)


class EventSeries(UUIDPrimaryKeyMixin, Base):
    """Шаблон повторений: генератор конкретных событий вперёд."""

    __tablename__ = "event_series"
    __table_args__ = (Index("ix_event_series_team_id", "team_id"),)

    team_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), nullable=False
    )
    rule: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Event(UUIDPrimaryKeyMixin, Base):
    """Служение/мероприятие.

    Типы событий (`type`):
    - `service` — служение; может иметь связанные репетиции.
    - `rehearsal` — репетиция как отдельное событие, привязанное к служению
      через `service_event_id`; своё время (`service_datetime`), своё место,
      свои назначения. Сет-лист берётся у связанного служения.

    `soundcheck_datetime` — саундчек в день служения (раньше него), опционально;
    показывается как информация в расписании служения, отдельным событием не является.

    `rehearsal_datetime` — устаревшее поле (репетиция теперь отдельное событие);
    сохранено для обратной совместимости, новыми сценариями не заполняется.
    """

    __tablename__ = "events"
    __table_args__ = (
        Index("ix_events_team_service_datetime", "team_id", "service_datetime"),
        Index("ix_events_series_id", "series_id"),
        Index("ix_events_service_event_id", "service_event_id"),
    )

    team_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), nullable=False
    )
    series_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("event_series.id", ondelete="SET NULL"), nullable=True
    )
    # Родительское служение для репетиции (только для `type='rehearsal'`).
    # При удалении служения репетиция становится самостоятельной (SET NULL).
    service_event_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("events.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    service_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # Саундчек в день служения (раньше него). Опционально.
    soundcheck_datetime: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Устаревшее: репетиция теперь отдельное событие (`type='rehearsal'`).
    rehearsal_datetime: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class EventAssignment(UUIDPrimaryKeyMixin, Base):
    """Назначение участника на событие. Носитель статуса участия (один на человека)."""

    __tablename__ = "event_assignments"
    __table_args__ = (
        UniqueConstraint("event_id", "membership_id", name="event_membership"),
        CheckConstraint(f"status IN ({_ASSIGNMENT_STATUSES})", name="status"),
        Index("ix_event_assignments_membership_id", "membership_id"),
        Index("ix_event_assignments_event_status", "event_id", "status"),
    )

    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("events.id", ondelete="CASCADE"), nullable=False
    )
    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("memberships.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=EventAssignmentStatus.PENDING
    )
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Ссылка на последнее Telegram-сообщение с кнопками подтверждения (для edit после ответа в app).
    telegram_confirm_chat_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    telegram_confirm_message_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class EventAssignmentRole(UUIDPrimaryKeyMixin, Base):
    """Функции участника на этом событии (может быть несколько)."""

    __tablename__ = "event_assignment_roles"
    __table_args__ = (
        UniqueConstraint("assignment_id", "team_role_id", name="assignment_team_role"),
        Index("ix_event_assignment_roles_team_role_id", "team_role_id"),
    )

    assignment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("event_assignments.id", ondelete="CASCADE"),
        nullable=False,
    )
    team_role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("team_roles.id", ondelete="RESTRICT"), nullable=False
    )


class EventRoleRequirement(UUIDPrimaryKeyMixin, Base):
    """Ожидаемая функция в составе служения (кастомный оверрайд дефолтного каталога)."""

    __tablename__ = "event_role_requirements"
    __table_args__ = (
        UniqueConstraint("event_id", "team_role_id", name="event_role_req"),
        CheckConstraint("required_count >= 1", name="required_count_positive"),
        Index("ix_event_role_requirements_event_id", "event_id"),
    )

    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("events.id", ondelete="CASCADE"), nullable=False
    )
    team_role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("team_roles.id", ondelete="RESTRICT"), nullable=False
    )
    required_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
