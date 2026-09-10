"""Сервис экрана «Подготовка к служению»: агрегат по сет-листу и статус подготовки песни.

Экранный агрегат: собирает событие, функции участника, песни сет-листа, их материалы
и личный статус подготовки. Личные prefs и пометки к секциям — `song_prefs_service`.
Правило вычисления статуса — чистая функция `compute_prep_status`.
"""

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
from app.repositories import event_repo, prepare_repo, setlist_repo, song_repo, team_repo
from app.schemas.material import MaterialWithProgressRead
from app.schemas.prepare import (
    PrepareEventRead,
    PrepareMaterialRead,
    PrepareRead,
    PrepareSongDetailRead,
    PrepareSongRead,
    PrepareSummaryRead,
    SectionNoteRead,
    SongPrepContextActiveEventRead,
    SongPrepContextRead,
)
from app.services.material_service import MaterialService

logger = logging.getLogger(__name__)


def compute_prep_status(
    materials: list[MaterialWithProgressRead],
    prep_row: EventSongPrepStatus | None,
) -> str:
    """Статус подготовки песни для списка.

    «Разобрал» ставится только явно и не пересчитывается. Иначе: есть открытые материалы
    или был визит на страницу песни → «в работе», ничего не трогали → «не начато».
    """
    if prep_row is not None and prep_row.status == SongPrepStatus.READY:
        return SongPrepStatus.READY

    visited = prep_row is not None and prep_row.visited_at is not None

    if materials:
        all_not_opened = all(m.progress == MaterialProgressStatus.NOT_OPENED for m in materials)
        if all_not_opened and not visited:
            return SongPrepStatus.NOT_STARTED
        return SongPrepStatus.IN_PROGRESS

    return SongPrepStatus.IN_PROGRESS if visited else SongPrepStatus.NOT_STARTED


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
            team_id=team_id, event_id=event_id, membership=membership
        )
        items, songs_by_id = await self._require_setlist_songs(event_id=event_id, team_id=team_id)

        prep_rows = await prepare_repo.list_prep_statuses_for_event(
            self._db, membership_id=membership.id, event_id=event_id
        )
        prep_by_song = {row.song_id: row for row in prep_rows}

        song_reads: list[PrepareSongRead] = []
        for item in items:
            song = songs_by_id.get(item.song_id)
            if song is None:
                continue
            materials = await self._materials.my_materials_for_roles(
                team_id=team_id, song_id=song.id, user_id=user_id, role_ids=role_ids
            )
            song_reads.append(
                PrepareSongRead(
                    song_id=song.id,
                    title=song.title,
                    key=item.key,
                    position=item.position,
                    prep_status=compute_prep_status(materials, prep_by_song.get(song.id)),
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
                songs_ready=sum(1 for s in song_reads if s.prep_status == SongPrepStatus.READY),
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
            team_id=team_id, event_id=event_id, membership=membership
        )
        item, song = await self._require_setlist_song(
            team_id=team_id, event_id=event_id, song_id=song_id
        )
        materials = await self._materials.my_materials_for_roles(
            team_id=team_id, song_id=song_id, user_id=user_id, role_ids=role_ids
        )
        status = await self._touch_prep_status(
            membership_id=membership.id, event_id=event_id, song_id=song_id, materials=materials
        )

        prefs = await prepare_repo.get_prefs(self._db, membership_id=membership.id, song_id=song_id)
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
            prep_view_preset=prefs.prep_view_preset if prefs else PrepViewPreset.FULL,
            materials=[PrepareMaterialRead.model_validate(m) for m in materials],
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
        """Явно меняет статус подготовки («Разобрал» / снять галочку).

        Raises:
            ValidationError: неизвестный статус.
            NotFoundError: песни нет в сет-листе этого служения.
        """
        if status not in set(SongPrepStatus):
            raise ValidationError("Недопустимый статус подготовки")

        await self._require_assignment_context(
            team_id=team_id, event_id=event_id, membership=membership
        )
        item, song = await self._require_setlist_song(
            team_id=team_id, event_id=event_id, song_id=song_id
        )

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
        notes = await prepare_repo.list_section_notes(
            self._db, membership_id=membership.id, song_id=song_id
        )

        active_event: SongPrepContextActiveEventRead | None = None
        match = await prepare_repo.find_active_event_for_song(
            self._db,
            team_id=team_id,
            membership_id=membership.id,
            song_id=song_id,
            now=datetime.now(UTC),
        )
        if match is not None:
            event, item = match
            _, role_ids, _ = await self._require_assignment_context(
                team_id=team_id, event_id=event.id, membership=membership
            )
            materials = await self._materials.my_materials_for_roles(
                team_id=team_id, song_id=song_id, user_id=user_id, role_ids=role_ids
            )
            status = await self._touch_prep_status(
                membership_id=membership.id,
                event_id=event.id,
                song_id=song_id,
                materials=materials,
            )
            active_event = SongPrepContextActiveEventRead(
                event_id=event.id,
                title=event.title,
                service_datetime=event.service_datetime,
                key=item.key,
                prep_status=status,
                materials=[PrepareMaterialRead.model_validate(m) for m in materials],
            )

        await self._db.commit()

        return SongPrepContextRead(
            prep_view_preset=prefs.prep_view_preset if prefs else PrepViewPreset.FULL,
            section_notes=[SectionNoteRead.model_validate(n) for n in notes],
            active_event=active_event,
        )

    async def _touch_prep_status(
        self,
        *,
        membership_id: uuid.UUID,
        event_id: uuid.UUID,
        song_id: uuid.UUID,
        materials: list[MaterialWithProgressRead],
    ) -> str:
        """Отмечает визит на страницу песни и возвращает актуальный статус (без commit).

        Первый визит переводит «не начато» в «в работе» — участник уже открыл разбор.
        """
        prep_row = await prepare_repo.get_prep_status(
            self._db, membership_id=membership_id, event_id=event_id, song_id=song_id
        )
        if prep_row is None or prep_row.visited_at is None:
            prep_row = await prepare_repo.upsert_prep_status(
                self._db,
                membership_id=membership_id,
                event_id=event_id,
                song_id=song_id,
                status=prep_row.status if prep_row is not None else SongPrepStatus.NOT_STARTED,
                mark_visited=True,
            )

        status = compute_prep_status(materials, prep_row)
        if status == SongPrepStatus.NOT_STARTED:
            status = SongPrepStatus.IN_PROGRESS
            await prepare_repo.upsert_prep_status(
                self._db,
                membership_id=membership_id,
                event_id=event_id,
                song_id=song_id,
                status=status,
            )
        return status

    async def _require_assignment_context(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        membership: Membership,
    ) -> tuple[Event, set[uuid.UUID], list[str]]:
        """Событие, функции участника на нём и их названия; без назначения — 403."""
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
        """Позиции сет-листа и песни по id; пустой или отсутствующий сет-лист — 404."""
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

    async def _require_setlist_song(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID, song_id: uuid.UUID
    ) -> tuple[SetlistItem, Song]:
        """Одна песня сет-листа с её позицией."""
        items, songs_by_id = await self._require_setlist_songs(event_id=event_id, team_id=team_id)
        item = next((i for i in items if i.song_id == song_id), None)
        song = songs_by_id.get(song_id)
        if item is None or song is None:
            raise NotFoundError("Песня не найдена в сет-листе этого служения")
        return item, song
