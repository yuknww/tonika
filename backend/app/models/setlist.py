"""Модели сет-листа: сет-лист события и его позиции (песни)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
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
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin


class Setlist(UUIDPrimaryKeyMixin, Base):
    """Сет-лист одного события (1:1)."""

    __tablename__ = "setlists"
    __table_args__ = (
        UniqueConstraint("event_id", name="event_id"),
        UniqueConstraint("public_token", name="public_token"),
    )

    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("events.id", ondelete="CASCADE"), nullable=False
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    public_token: Mapped[str | None] = mapped_column(String(64), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class SetlistItem(UUIDPrimaryKeyMixin, Base):
    """Песня в сет-листе с тональностью и порядком на конкретное служение."""

    __tablename__ = "setlist_items"
    __table_args__ = (
        UniqueConstraint("setlist_id", "position", name="setlist_position"),
        Index("ix_setlist_items_setlist_id", "setlist_id"),
        Index("ix_setlist_items_song_id", "song_id"),
    )

    setlist_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("setlists.id", ondelete="CASCADE"), nullable=False
    )
    song_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="RESTRICT"), nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    key: Mapped[str | None] = mapped_column(String(10), nullable=True)
    bpm: Mapped[int | None] = mapped_column(Integer, nullable=True)
    leader_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("memberships.id", ondelete="SET NULL"), nullable=True
    )
    transition: Mapped[str | None] = mapped_column(String(200), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
