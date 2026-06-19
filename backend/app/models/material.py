"""Модели материалов песни: разбор по функции и прогресс участника."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin
from app.models.enums import MaterialProgressStatus, SongMaterialKind

_MATERIAL_KINDS = ", ".join(f"'{kind}'" for kind in SongMaterialKind)
_PROGRESS_STATUSES = ", ".join(f"'{status}'" for status in MaterialProgressStatus)


class SongMaterial(UUIDPrimaryKeyMixin, Base):
    """Разбор/материал по песне. Привязка к функции определяет, кому он виден."""

    __tablename__ = "song_materials"
    __table_args__ = (
        CheckConstraint(f"kind IN ({_MATERIAL_KINDS})", name="kind"),
        # Заметка (note) — это просто текст; для остальных типов нужна ссылка или файл.
        CheckConstraint(
            "kind = 'note' OR url IS NOT NULL OR file_id IS NOT NULL",
            name="url_or_file",
        ),
        Index("ix_song_materials_song_id", "song_id"),
        Index("ix_song_materials_team_role_id", "team_role_id"),
    )

    song_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("songs.id", ondelete="CASCADE"), nullable=False
    )
    team_role_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("team_roles.id", ondelete="SET NULL"), nullable=True
    )
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    file_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("files.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class MaterialProgress(UUIDPrimaryKeyMixin, Base):
    """Отметка участника по материалу (открыл/посмотрел/готово)."""

    __tablename__ = "material_progress"
    __table_args__ = (
        UniqueConstraint("material_id", "user_id", name="material_user"),
        CheckConstraint(f"status IN ({_PROGRESS_STATUSES})", name="status"),
        Index("ix_material_progress_user_id", "user_id"),
    )

    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("song_materials.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=MaterialProgressStatus.NOT_OPENED
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
