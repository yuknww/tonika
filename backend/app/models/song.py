"""Модели песен: песня, версия (ChordPro) и источник/оригинал."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import SongSourceType

_SOURCE_TYPES = ", ".join(f"'{kind}'" for kind in SongSourceType)


class Song(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Песня в базе команды."""

    __tablename__ = "songs"
    __table_args__ = (
        Index("ix_songs_team_id", "team_id"),
        Index("ix_songs_team_title", "team_id", "title"),
    )

    team_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    artist: Mapped[str | None] = mapped_column(String(200), nullable=True)
    language: Mapped[str | None] = mapped_column(String(20), nullable=True)
    original_key: Mapped[str | None] = mapped_column(String(10), nullable=True)
    default_key: Mapped[str | None] = mapped_column(String(10), nullable=True)
    bpm: Mapped[int | None] = mapped_column(Integer, nullable=True)
    meter: Mapped[str | None] = mapped_column(String(10), nullable=True)
    tags: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default="{}"
    )
    copied_from_song_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="SET NULL"), nullable=True
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class SongVersion(UUIDPrimaryKeyMixin, Base):
    """Версия текста с аккордами (ChordPro)."""

    __tablename__ = "song_versions"
    __table_args__ = (
        Index("ix_song_versions_song_id", "song_id"),
        Index(
            "uq_song_versions_song_primary",
            "song_id",
            unique=True,
            postgresql_where="is_primary",
        ),
    )

    song_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="CASCADE"), nullable=False
    )
    key: Mapped[str | None] = mapped_column(String(10), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class SongSource(UUIDPrimaryKeyMixin, Base):
    """Источник/оригинал песни."""

    __tablename__ = "song_sources"
    __table_args__ = (
        CheckConstraint(f"type IN ({_SOURCE_TYPES})", name="type"),
        Index("ix_song_sources_song_id", "song_id"),
    )

    song_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(String(20), nullable=False, default=SongSourceType.OTHER)
    url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    artist: Mapped[str | None] = mapped_column(String(200), nullable=True)
    original_key: Mapped[str | None] = mapped_column(String(10), nullable=True)
    team_key: Mapped[str | None] = mapped_column(String(10), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
