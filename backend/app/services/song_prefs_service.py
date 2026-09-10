"""Сервис личных настроек участника по песне: пресет вида и пометки к секциям ChordPro.

Данные привязаны к членству (`MembershipSongPrefs`, `MembershipSongSectionNote`) и не зависят
от конкретного служения — поэтому это отдельный сервис, а не часть экрана подготовки.
Наружу отдаёт Pydantic-схемы `app.schemas.prepare`.
"""

from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, ValidationError
from app.models.enums import PrepViewPreset
from app.models.membership import Membership
from app.repositories import prepare_repo, song_repo
from app.schemas.prepare import SectionNoteRead, SongPrefsRead


class SongPrefsService:
    """Персональные настройки песни: пресет вида и пометки к секциям."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def update_prefs(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        membership: Membership,
        prep_view_preset: str,
    ) -> SongPrefsRead:
        """Обновляет пресет вида текста для песни.

        Raises:
            ValidationError: неизвестный пресет.
            NotFoundError: песня не найдена в команде.
        """
        if prep_view_preset not in set(PrepViewPreset):
            raise ValidationError("Недопустимый пресет вида")
        await self._require_song(team_id=team_id, song_id=song_id)

        row = await prepare_repo.upsert_prefs(
            self._db,
            membership_id=membership.id,
            song_id=song_id,
            prep_view_preset=prep_view_preset,
        )
        await self._db.commit()
        return SongPrefsRead(prep_view_preset=row.prep_view_preset)

    async def list_section_notes(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        membership: Membership,
    ) -> list[SectionNoteRead]:
        """Возвращает личные пометки к секциям.

        Raises:
            NotFoundError: песня не найдена в команде.
        """
        await self._require_song(team_id=team_id, song_id=song_id)
        notes = await prepare_repo.list_section_notes(
            self._db, membership_id=membership.id, song_id=song_id
        )
        return [SectionNoteRead.model_validate(n) for n in notes]

    async def upsert_section_note(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        membership: Membership,
        section_index: int,
        section_title: str,
        note: str,
    ) -> SectionNoteRead | None:
        """Сохраняет пометку к секции; пустая `note` удаляет её (тогда возвращает `None`).

        Raises:
            NotFoundError: песня не найдена в команде.
        """
        await self._require_song(team_id=team_id, song_id=song_id)
        row = await prepare_repo.upsert_section_note(
            self._db,
            membership_id=membership.id,
            song_id=song_id,
            section_index=section_index,
            section_title=section_title,
            note=note,
        )
        await self._db.commit()
        return SectionNoteRead.model_validate(row) if row is not None else None

    async def _require_song(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> None:
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")
