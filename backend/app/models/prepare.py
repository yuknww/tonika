"""Личные настройки подготовки: пресет вида, статус к служению, пометки к секциям."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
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
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import PrepViewPreset, SongPrepStatus

_PREP_VIEW_PRESETS = ", ".join(f"'{p}'" for p in PrepViewPreset)
_SONG_PREP_STATUSES = ", ".join(f"'{s}'" for s in SongPrepStatus)


class MembershipSongPrefs(Base):
    """Персональный пресет вида текста песни (не привязан к событию)."""

    __tablename__ = "membership_song_prefs"
    __table_args__ = (
        UniqueConstraint("membership_id", "song_id", name="membership_song"),
        CheckConstraint(f"prep_view_preset IN ({_PREP_VIEW_PRESETS})", name="prep_view_preset"),
        Index("ix_membership_song_prefs_song_id", "song_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("memberships.id", ondelete="CASCADE"), nullable=False
    )
    song_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="CASCADE"), nullable=False
    )
    prep_view_preset: Mapped[str] = mapped_column(
        String(20), nullable=False, default=PrepViewPreset.FULL
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class EventSongPrepStatus(Base):
    """Статус подготовки песни участником к конкретному служению."""

    __tablename__ = "event_song_prep_status"
    __table_args__ = (
        UniqueConstraint("membership_id", "event_id", "song_id", name="membership_event_song"),
        CheckConstraint(f"status IN ({_SONG_PREP_STATUSES})", name="status"),
        Index("ix_event_song_prep_status_event_id", "event_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("memberships.id", ondelete="CASCADE"), nullable=False
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("events.id", ondelete="CASCADE"), nullable=False
    )
    song_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=SongPrepStatus.NOT_STARTED
    )
    visited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class MembershipSongSectionNote(Base):
    """Личная пометка участника к секции ChordPro (`# …`)."""

    __tablename__ = "membership_song_section_notes"
    __table_args__ = (
        UniqueConstraint(
            "membership_id", "song_id", "section_index", name="membership_song_section"
        ),
        Index("ix_membership_song_section_notes_song_id", "song_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)

    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("memberships.id", ondelete="CASCADE"), nullable=False
    )
    song_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="CASCADE"), nullable=False
    )
    section_index: Mapped[int] = mapped_column(Integer, nullable=False)
    section_title: Mapped[str] = mapped_column(String(200), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
