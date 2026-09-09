"""Сервис личного кросс-командного главного экрана участника (`/me/home`).

Агрегирует данные пользователя сразу по ВСЕМ его активным членствам: ближайшее
служение, ожидающие ответа назначения, «моя неделя» и материалы «что разобрать».
Каждая карточка помечена своей командой.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import EventAssignmentStatus, MaterialProgressStatus
from app.models.event import Event, EventAssignment
from app.models.team import Team
from app.repositories import event_repo, material_repo, me_repo
from app.schemas.me import MeEventRead, MeHomeRead, MePendingRead, MeToLearnRead

# Горизонт «моей недели»: ближайшие события на две недели вперёд.
_WEEK_HORIZON_DAYS = 14
# Сколько материалов показываем в блоке «что разобрать».
_TO_LEARN_LIMIT = 12


class MeService:
    """Бизнес-логика личного кросс-командного главного экрана."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def home(self, *, user_id: uuid.UUID) -> MeHomeRead:
        """Собирает главный экран участника по всем его командам."""
        now = datetime.now(UTC)

        memberships = await me_repo.list_active_memberships_with_team(self._db, user_id=user_id)
        team_ids = [team.id for _membership, team in memberships]
        if not team_ids:
            return MeHomeRead()

        rows = await me_repo.list_upcoming_assignments(self._db, user_id=user_id, now=now)
        roles_by_assignment = await self._role_names_by_assignment(
            [assignment.id for assignment, _e, _t in rows]
        )
        # Для репетиции сет-лист хранится у связанного служения — считаем песни по нему.
        song_counts = await me_repo.song_counts_by_event(
            self._db,
            event_ids=[event.service_event_id or event.id for _a, event, _t in rows],
        )

        events = [
            self._to_event_read(assignment, event, team, roles_by_assignment, song_counts)
            for assignment, event, team in rows
        ]
        horizon = now + timedelta(days=_WEEK_HORIZON_DAYS)

        next_event = events[0] if events else None
        week = [e for e in events if e.service_datetime <= horizon]
        pending = [
            self._to_pending_read(assignment, event, team, roles_by_assignment)
            for assignment, event, team in rows
            if assignment.status == EventAssignmentStatus.PENDING
        ]
        to_learn = await self._build_to_learn(user_id=user_id, team_ids=team_ids)

        return MeHomeRead(
            next_event=next_event,
            pending=pending,
            week=week,
            to_learn=to_learn,
        )

    @staticmethod
    def _to_event_read(
        assignment: EventAssignment,
        event: Event,
        team: Team,
        roles_by_assignment: dict[uuid.UUID, list[str]],
        song_counts: dict[uuid.UUID, int],
    ) -> MeEventRead:
        """Маппит строку (назначение, событие, команда) в карточку события."""
        return MeEventRead(
            event_id=event.id,
            team_id=team.id,
            team_name=team.name,
            title=event.title,
            type=event.type,
            service_event_id=event.service_event_id,
            service_datetime=event.service_datetime,
            soundcheck_datetime=event.soundcheck_datetime,
            location=event.location,
            my_status=assignment.status,
            my_role_names=roles_by_assignment.get(assignment.id, []),
            song_count=song_counts.get(event.service_event_id or event.id, 0),
        )

    @staticmethod
    def _to_pending_read(
        assignment: EventAssignment,
        event: Event,
        team: Team,
        roles_by_assignment: dict[uuid.UUID, list[str]],
    ) -> MePendingRead:
        """Маппит ожидающее назначение в карточку «ждёт ответа»."""
        return MePendingRead(
            assignment_id=assignment.id,
            event_id=event.id,
            team_id=team.id,
            team_name=team.name,
            title=event.title,
            type=event.type,
            service_datetime=event.service_datetime,
            soundcheck_datetime=event.soundcheck_datetime,
            my_role_names=roles_by_assignment.get(assignment.id, []),
            status=assignment.status,
        )

    async def _build_to_learn(
        self, *, user_id: uuid.UUID, team_ids: list[uuid.UUID]
    ) -> list[MeToLearnRead]:
        """Материалы «что разобрать» по функциям пользователя (кросс-командно).

        Исключает просмотренные материалы, чтобы показывать только «новое».
        """
        role_ids = await me_repo.list_role_ids_for_user(self._db, user_id=user_id)
        rows = await me_repo.list_materials_to_learn(self._db, team_ids=team_ids, role_ids=role_ids)
        material_ids = [material.id for material, _song, _team, _role in rows]
        progress_rows = await material_repo.list_progress_for_user(
            self._db, user_id=user_id, material_ids=material_ids
        )
        progress_by_material = {p.material_id: p.status for p in progress_rows}

        # Дедуп: одна карточка на песню в команде. У песни может быть несколько материалов
        # (общий разбор + материал под функцию), но «что разобрать» — список песен, не
        # материалов, поэтому песня не должна повторяться. Предпочитаем материал, нацеленный
        # на мою функцию (role_name задан) — он конкретнее общего.
        cards: dict[tuple[uuid.UUID, uuid.UUID], MeToLearnRead] = {}
        order: list[tuple[uuid.UUID, uuid.UUID]] = []
        for material, song, team, role_name in rows:
            progress = progress_by_material.get(material.id, MaterialProgressStatus.NOT_OPENED)
            if progress != MaterialProgressStatus.NOT_OPENED:
                continue
            key = (team.id, song.id)
            existing = cards.get(key)
            if existing is not None and not (existing.role_name is None and role_name is not None):
                continue
            card = MeToLearnRead(
                material_id=material.id,
                song_id=song.id,
                song_title=song.title,
                team_id=team.id,
                team_name=team.name,
                kind=material.kind,
                title=material.title,
                role_name=role_name,
                progress=progress,
            )
            if existing is None:
                order.append(key)
            cards[key] = card

        return [cards[key] for key in order[:_TO_LEARN_LIMIT]]

    async def _role_names_by_assignment(
        self, assignment_ids: list[uuid.UUID]
    ) -> dict[uuid.UUID, list[str]]:
        """Возвращает названия функций (event_role) по каждому назначению."""
        rows = await event_repo.list_assignment_role_names(self._db, assignment_ids=assignment_ids)
        result: dict[uuid.UUID, list[str]] = {}
        for assignment_id, role_name in rows:
            result.setdefault(assignment_id, []).append(role_name)
        return result
