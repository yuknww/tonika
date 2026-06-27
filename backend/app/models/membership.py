"""Модели членства: членство в команде и функции участника."""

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
from app.models.enums import AccessLevel, MembershipRoleKind

_ACCESS_LEVELS = ", ".join(f"'{level}'" for level in AccessLevel)
_ROLE_KINDS = ", ".join(f"'{kind}'" for kind in MembershipRoleKind)


class Membership(UUIDPrimaryKeyMixin, Base):
    """Связь пользователь ↔ команда. Носитель прав и `last_served_at`."""

    __tablename__ = "memberships"
    __table_args__ = (
        UniqueConstraint("user_id", "team_id", name="user_team"),
        CheckConstraint(f"access_level IN ({_ACCESS_LEVELS})", name="access_level"),
        Index("ix_memberships_team_access", "team_id", "access_level"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    team_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), nullable=False
    )
    access_level: Mapped[str] = mapped_column(
        String(20), nullable=False, default=AccessLevel.MEMBER
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_served_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    access_level_changed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class MembershipRole(UUIDPrimaryKeyMixin, Base):
    """Функция участника в команде и её тип (основная/дополнительная)."""

    __tablename__ = "membership_roles"
    __table_args__ = (
        UniqueConstraint("membership_id", "team_role_id", name="membership_team_role"),
        CheckConstraint(f"kind IN ({_ROLE_KINDS})", name="kind"),
    )

    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("memberships.id", ondelete="CASCADE"), nullable=False
    )
    team_role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("team_roles.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(
        String(20), nullable=False, default=MembershipRoleKind.PRIMARY
    )
    can_substitute: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
