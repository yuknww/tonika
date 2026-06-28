"""Сервис подготовки к служению: агрегат по сет-листу, prefs, пометки к секциям."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, PermissionDeniedError, ValidationError
from app.models.enums import MaterialProgressStatus, PrepViewPreset, SongPrepStatus
from app.models.event import Event
from app.models.membership import Membership
from app.models.prepare import EventSongPrepStatus
from app.models.setlist import SetlistItem
from app.models.song import Song
from app.repositories import (
    event_repo,
    prepare_repo,
    setlist_repo,
    song_repo,
    team_repo,
)
from app.schemas.prepare import (
    PrepareEventRead,
    PrepareMaterialRead,
    PrepareRead,
    PrepareSongDetailRead,
    PrepareSongRead,
    PrepareSummaryRead,
    SectionNoteRead,
    SongPrefsRead,
    SongPrepContextActiveEventRead,
    SongPrepContextRead,
)
from app.services.material_service import MaterialService, MaterialWithProgress

logger = logging.getLogger(__name__)


class PrepareService:
    """Бизнес-логика экрана «Подготовка к служению»."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db
        self._materials = MaterialService(db)

    async def get_prepare(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        membership: Membership,
        user_id: uuid.UUID,
    ) -> PrepareRead:
        """Возвращает агрегат подготовки к служению."""
        event, role_ids, role_names = await self._require_assignment_context(
            team_id=team_id,
            event_id=event_id,
            membership=membership,
        )
        items, songs_by_id = await self._require_setlist_songs(event_id=event_id, team_id=team_id)

        prep_rows = await prepare_repo.list_prep_statuses_for_event(
            self._db, membership_id=membership.id, event_id=event_id
        )
        prep_by_song = {row.song_id: row for row in prep_rows}

        song_reads: list[PrepareSongRead] = []
        ready_count = 0

        for item in items:
            song = songs_by_id.get(item.song_id)
            if song is None:
                continue
            materials = await self._materials.my_materials_for_roles(
                team_id=team_id,
                song_id=song.id,
                user_id=user_id,
                role_ids=role_ids,
            )
            prep_row = prep_by_song.get(song.id)
            status = _compute_prep_status(materials, prep_row)
            if status == SongPrepStatus.READY:
                ready_count += 1
            song_reads.append(
                PrepareSongRead(
                    song_id=song.id,
                    title=song.title,
                    key=item.key,
                    position=item.position,
                    prep_status=status,
                )
            )

        return PrepareRead(
            event=PrepareEventRead(
                event_id=event.id,
                title=event.title,
                service_datetime=event.service_datetime,
                soundcheck_datetime=event.soundcheck_datetime,
                rehearsal_datetime=event.rehearsal_datetime,
                my_role_ids=list(role_ids),
                my_role_names=role_names,
            ),
            summary=PrepareSummaryRead(
                songs_total=len(song_reads),
                songs_ready=ready_count,
            ),
            songs=song_reads,
        )

    async def get_song_detail(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        song_id: uuid.UUID,
        membership: Membership,
        user_id: uuid.UUID,
    ) -> PrepareSongDetailRead:
        """Возвращает детали подготовки песни; отмечает первый визит."""
        _, role_ids, _ = await self._require_assignment_context(
            team_id=team_id,
            event_id=event_id,
            membership=membership,
        )
        items, songs_by_id = await self._require_setlist_songs(event_id=event_id, team_id=team_id)

        item = next((i for i in items if i.song_id == song_id), None)
        song = songs_by_id.get(song_id)
        if item is None or song is None:
            raise NotFoundError("Песня не найдена в сет-листе этого служения")

        materials = await self._materials.my_materials_for_roles(
            team_id=team_id,
            song_id=song_id,
            user_id=user_id,
            role_ids=role_ids,
        )

        prep_row = await prepare_repo.get_prep_status(
            self._db,
            membership_id=membership.id,
            event_id=event_id,
            song_id=song_id,
        )
        if prep_row is None:
            prep_row = await prepare_repo.upsert_prep_status(
                self._db,
                membership_id=membership.id,
                event_id=event_id,
                song_id=song_id,
                status=SongPrepStatus.NOT_STARTED,
                mark_visited=True,
            )
        elif prep_row.visited_at is None:
            prep_row = await prepare_repo.upsert_prep_status(
                self._db,
                membership_id=membership.id,
                event_id=event_id,
                song_id=song_id,
                status=prep_row.status,
                mark_visited=True,
            )

        status = _compute_prep_status(materials, prep_row)
        if status == SongPrepStatus.NOT_STARTED:
            status = SongPrepStatus.IN_PROGRESS
            await prepare_repo.upsert_prep_status(
                self._db,
                membership_id=membership.id,
                event_id=event_id,
                song_id=song_id,
                status=status,
            )

        prefs = await prepare_repo.get_prefs(self._db, membership_id=membership.id, song_id=song_id)
        preset = prefs.prep_view_preset if prefs else PrepViewPreset.FULL

        notes = await prepare_repo.list_section_notes(
            self._db, membership_id=membership.id, song_id=song_id
        )

        await self._db.commit()

        return PrepareSongDetailRead(
            song_id=song.id,
            title=song.title,
            key=item.key,
            position=item.position,
            prep_status=status,
            prep_view_preset=preset,
            materials=[_material_to_read(m) for m in materials],
            section_notes=[SectionNoteRead.model_validate(n) for n in notes],
        )

    async def set_song_status(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        song_id: uuid.UUID,
        membership: Membership,
        user_id: uuid.UUID,
        status: str,
    ) -> PrepareSongRead:
        """Явно меняет статус подготовки («Разобрал» / снять галочку)."""
        if status not in set(SongPrepStatus):
            raise ValidationError("Недопустимый статус подготовки")

        await self._require_assignment_context(
            team_id=team_id, event_id=event_id, membership=membership
        )
        items, songs_by_id = await self._require_setlist_songs(event_id=event_id, team_id=team_id)
        item = next((i for i in items if i.song_id == song_id), None)
        song = songs_by_id.get(song_id)
        if item is None or song is None:
            raise NotFoundError("Песня не найдена в сет-листе этого служения")

        await prepare_repo.upsert_prep_status(
            self._db,
            membership_id=membership.id,
            event_id=event_id,
            song_id=song_id,
            status=status,
            mark_visited=True,
        )
        await self._db.commit()

        return PrepareSongRead(
            song_id=song.id,
            title=song.title,
            key=item.key,
            position=item.position,
            prep_status=status,
        )

    async def update_prefs(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        membership: Membership,
        prep_view_preset: str,
    ) -> SongPrefsRead:
        """Обновляет пресет вида для песни."""
        if prep_view_preset not in set(PrepViewPreset):
            raise ValidationError("Недопустимый пресет вида")

        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")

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
        """Возвращает личные пометки к секциям."""
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")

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
        """Сохраняет или удаляет пометку к секции."""
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")

        row = await prepare_repo.upsert_section_note(
            self._db,
            membership_id=membership.id,
            song_id=song_id,
            section_index=section_index,
            section_title=section_title,
            note=note,
        )
        await self._db.commit()
        if row is None:
            return None
        return SectionNoteRead.model_validate(row)

    async def get_song_prep_context(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        membership: Membership,
        user_id: uuid.UUID,
    ) -> SongPrepContextRead:
        """Агрегат подготовки на экране песни: prefs, заметки, опционально активное служение."""
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")

        prefs = await prepare_repo.get_prefs(self._db, membership_id=membership.id, song_id=song_id)
        preset = prefs.prep_view_preset if prefs else PrepViewPreset.FULL

        notes = await prepare_repo.list_section_notes(
            self._db, membership_id=membership.id, song_id=song_id
        )

        active_event: SongPrepContextActiveEventRead | None = None
        now = datetime.now(UTC)
        match = await prepare_repo.find_active_event_for_song(
            self._db,
            team_id=team_id,
            membership_id=membership.id,
            song_id=song_id,
            now=now,
        )

        if match is not None:
            event, item = match
            _, role_ids, _ = await self._require_assignment_context(
                team_id=team_id,
                event_id=event.id,
                membership=membership,
            )
            materials = await self._materials.my_materials_for_roles(
                team_id=team_id,
                song_id=song_id,
                user_id=user_id,
                role_ids=role_ids,
            )

            prep_row = await prepare_repo.get_prep_status(
                self._db,
                membership_id=membership.id,
                event_id=event.id,
                song_id=song_id,
            )
            if prep_row is None:
                prep_row = await prepare_repo.upsert_prep_status(
                    self._db,
                    membership_id=membership.id,
                    event_id=event.id,
                    song_id=song_id,
                    status=SongPrepStatus.NOT_STARTED,
                    mark_visited=True,
                )
            elif prep_row.visited_at is None:
                prep_row = await prepare_repo.upsert_prep_status(
                    self._db,
                    membership_id=membership.id,
                    event_id=event.id,
                    song_id=song_id,
                    status=prep_row.status,
                    mark_visited=True,
                )

            status = _compute_prep_status(materials, prep_row)
            if status == SongPrepStatus.NOT_STARTED:
                status = SongPrepStatus.IN_PROGRESS
                await prepare_repo.upsert_prep_status(
                    self._db,
                    membership_id=membership.id,
                    event_id=event.id,
                    song_id=song_id,
                    status=status,
                )

            active_event = SongPrepContextActiveEventRead(
                event_id=event.id,
                title=event.title,
                service_datetime=event.service_datetime,
                key=item.key,
                prep_status=status,
                materials=[_material_to_read(m) for m in materials],
            )

        await self._db.commit()

        return SongPrepContextRead(
            prep_view_preset=preset,
            section_notes=[SectionNoteRead.model_validate(n) for n in notes],
            active_event=active_event,
        )

    async def _require_assignment_context(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        membership: Membership,
    ) -> tuple[Event, set[uuid.UUID], list[str]]:
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        assignment = await event_repo.get_assignment(
            self._db, event_id=event_id, membership_id=membership.id
        )
        if assignment is None:
            raise PermissionDeniedError("Вы не назначены на это служение")

        roles = await event_repo.list_assignment_roles(self._db, assignment_ids=[assignment.id])
        role_ids = {r.team_role_id for r in roles}
        role_names: list[str] = []
        for role_id in role_ids:
            role = await team_repo.get_role(self._db, team_id=team_id, role_id=role_id)
            if role is not None:
                role_names.append(role.name)
        role_names.sort()

        return event, role_ids, role_names

    async def _require_setlist_songs(
        self,
        *,
        event_id: uuid.UUID,
        team_id: uuid.UUID,
    ) -> tuple[list[SetlistItem], dict[uuid.UUID, Song]]:
        setlist = await setlist_repo.get_by_event(self._db, event_id=event_id)
        if setlist is None:
            raise NotFoundError("Сет-лист для этого служения ещё не создан")

        items = await setlist_repo.list_items(self._db, setlist_id=setlist.id)
        if not items:
            raise NotFoundError("Сет-лист пуст")

        songs_by_id: dict[uuid.UUID, Song] = {}
        for item in items:
            song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=item.song_id)
            if song is not None:
                songs_by_id[item.song_id] = song

        return items, songs_by_id


def _compute_prep_status(
    materials: list[MaterialWithProgress],
    prep_row: EventSongPrepStatus | None,
) -> str:
    """Вычисляет статус песни для списка подготовки."""
    if prep_row is not None and prep_row.status == SongPrepStatus.READY:
        return SongPrepStatus.READY

    visited = prep_row is not None and prep_row.visited_at is not None

    if materials:
        all_not_opened = all(
            s == MaterialProgressStatus.NOT_OPENED for s in [m.progress for m in materials]
        )
        if all_not_opened and not visited:
            return SongPrepStatus.NOT_STARTED
        return SongPrepStatus.IN_PROGRESS

    if visited:
        return SongPrepStatus.IN_PROGRESS
    return SongPrepStatus.NOT_STARTED


def _material_to_read(item: MaterialWithProgress) -> PrepareMaterialRead:
    material = item.material
    return PrepareMaterialRead(
        id=material.id,
        kind=material.kind,
        title=material.title,
        url=material.url,
        file_id=material.file_id,
        note=material.note,
        team_role_id=material.team_role_id,
        progress=item.progress,
    )
