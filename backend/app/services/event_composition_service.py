"""Сервис состава служения: ожидаемые функции, покрытие (явка) и кандидаты на замену.

Экран лидера на конкретном событии. Термины — по glossary: «состав служения»
(`EventRoleRequirement`), «покрытие» (функция закрыта, когда confirmed ≥ required),
«замена» (свободный участник с доступной функцией). Назначения создаёт `event_service`;
участников и их функции читает через `TeamMemberService`.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, ValidationError
from app.models.enums import EventAssignmentStatus
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, membership_repo, team_repo
from app.schemas.event_composition import (
    CompositionRoleRead,
    CoverageAssignmentRead,
    CoverageRead,
    EventCompositionRead,
    EventCompositionUpdate,
    RoleCoverageRead,
    SubstituteRead,
)
from app.services.team_member_service import TeamMemberService


class EventCompositionService:
    """Состав, покрытие и замены на служении.

    Args:
        db: сессия БД.
        realtime: публикатор SSE; пробрасывается делегату `TeamMemberService`, чьи
            write-методы без него молча не отправляют события участникам.
    """

    def __init__(self, db: AsyncSession, realtime: RealtimePublisher | None = None) -> None:
        self._db = db
        self._members = TeamMemberService(db, realtime)

    async def get_composition(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID
    ) -> EventCompositionRead:
        """Возвращает состав служения (дефолт или кастомный оверрайд).

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        expected, is_custom = await self._resolve_expected_roles(team_id=team_id, event_id=event_id)
        role_name_by_id = await self._role_names(team_id)
        roles_out = [
            CompositionRoleRead(
                team_role_id=rid,
                name=role_name_by_id.get(rid, "—"),
                required_count=count,
            )
            for rid, count in expected.items()
        ]
        return EventCompositionRead(event_id=event_id, is_custom=is_custom, roles=roles_out)

    async def update_composition(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        body: EventCompositionUpdate,
    ) -> EventCompositionRead:
        """Заменяет кастомный состав служения. Пустой список — сброс к дефолту.

        Raises:
            NotFoundError: событие не найдено.
            ValidationError: некорректные team_role_id или required_count.
        """
        await self._require_event(team_id=team_id, event_id=event_id)

        rows: list[tuple[uuid.UUID, int]] = []
        if body.roles:
            valid_ids = set(await self._role_names(team_id))
            seen: set[uuid.UUID] = set()
            for item in body.roles:
                if item.team_role_id in seen:
                    raise ValidationError("Дублирующаяся функция в составе")
                seen.add(item.team_role_id)
                if item.team_role_id not in valid_ids:
                    raise ValidationError("Функция не принадлежит этой команде")
                rows.append((item.team_role_id, item.required_count))

        await event_repo.replace_required_roles(self._db, event_id=event_id, rows=rows)
        await self._db.commit()
        return await self.get_composition(team_id=team_id, event_id=event_id)

    async def coverage(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> CoverageRead:
        """Возвращает сводку явки события: статусы, покрытие функций, кто не ответил.

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)

        rows = await event_repo.list_assignments_with_members(self._db, event_id=event_id)
        role_rows = await event_repo.list_assignment_roles(
            self._db, assignment_ids=[a.id for a, _, _ in rows]
        )
        role_name_by_id = await self._role_names(team_id)
        expected, _is_custom = await self._resolve_expected_roles(
            team_id=team_id, event_id=event_id
        )

        roles_by_assignment: dict[uuid.UUID, list[uuid.UUID]] = {}
        for role in role_rows:
            roles_by_assignment.setdefault(role.assignment_id, []).append(role.team_role_id)

        counts = {status.value: 0 for status in EventAssignmentStatus}
        assignments_out: list[CoverageAssignmentRead] = []
        unconfirmed: list[str] = []
        assigned_per_role: dict[uuid.UUID, int] = {}
        confirmed_per_role: dict[uuid.UUID, int] = {}

        for assignment, _membership, user in rows:
            counts[assignment.status] = counts.get(assignment.status, 0) + 1
            role_ids = roles_by_assignment.get(assignment.id, [])
            assignments_out.append(
                CoverageAssignmentRead(
                    assignment_id=assignment.id,
                    membership_id=assignment.membership_id,
                    display_name=user.display_name,
                    status=assignment.status,
                    comment=assignment.comment,
                    role_ids=role_ids,
                    role_names=[role_name_by_id.get(rid, "—") for rid in role_ids],
                )
            )
            if assignment.status == EventAssignmentStatus.PENDING:
                unconfirmed.append(user.display_name)
            for rid in role_ids:
                assigned_per_role[rid] = assigned_per_role.get(rid, 0) + 1
                if assignment.status == EventAssignmentStatus.CONFIRMED:
                    confirmed_per_role[rid] = confirmed_per_role.get(rid, 0) + 1

        roles_out = [
            RoleCoverageRead(
                team_role_id=rid,
                name=role_name_by_id.get(rid, "—"),
                assigned_count=assigned_per_role.get(rid, 0),
                confirmed_count=confirmed_per_role.get(rid, 0),
                required_count=expected.get(rid, 0),
                is_closed=(
                    expected.get(rid, 0) == 0
                    or confirmed_per_role.get(rid, 0) >= expected.get(rid, 0)
                ),
            )
            for rid in set(expected) | set(assigned_per_role)
        ]
        roles_out.sort(key=lambda r: r.name)

        return CoverageRead(
            event_id=event_id,
            counts=counts,
            assignments=assignments_out,
            roles=roles_out,
            unconfirmed=unconfirmed,
        )

    async def substitutes(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        team_role_id: uuid.UUID | None = None,
    ) -> list[SubstituteRead]:
        """Возвращает кандидатов на замену (свободны и давно не служили).

        Кандидат — активный участник, не назначенный на это событие, у которого
        есть доступная функция (опц. конкретная). Сортировка: давно не служившие
        сначала (last_served_at NULL → в начале).

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)

        members = await membership_repo.list_members(self._db, team_id=team_id)
        roles_map = await self._members.roles_by_membership(team_id=team_id)
        assigned_ids = set(
            await event_repo.list_assigned_membership_ids(self._db, event_id=event_id)
        )

        candidates: list[SubstituteRead] = []
        for membership, user in members:
            if not membership.is_active or membership.id in assigned_ids:
                continue
            available = [r for r in roles_map.get(membership.id, []) if r.is_available]
            if team_role_id is not None:
                available = [r for r in available if r.team_role_id == team_role_id]
            if not available:
                continue
            candidates.append(
                SubstituteRead(
                    membership_id=membership.id,
                    display_name=user.display_name,
                    last_served_at=membership.last_served_at,
                    role_names=[r.name for r in available],
                )
            )

        # Давно не служившие — в начале (None раньше любых дат).
        candidates.sort(
            key=lambda c: (
                c.last_served_at is not None,
                c.last_served_at or datetime.min.replace(tzinfo=UTC),
            )
        )
        return candidates

    async def _resolve_expected_roles(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID
    ) -> tuple[dict[uuid.UUID, int], bool]:
        """Ожидаемый состав `{team_role_id: required_count}` и признак кастомного оверрайда."""
        overrides = await event_repo.list_required_roles(self._db, event_id=event_id)
        if overrides:
            return {row.team_role_id: row.required_count for row in overrides}, True

        team_roles = await team_repo.list_roles(self._db, team_id=team_id)
        return {role.id: 1 for role in team_roles}, False

    async def _role_names(self, team_id: uuid.UUID) -> dict[uuid.UUID, str]:
        """Названия всех функций команды, включая архивные (в старых назначениях они есть)."""
        team_roles = await team_repo.list_roles(self._db, team_id=team_id, include_archived=True)
        return {r.id: r.name for r in team_roles}

    async def _require_event(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> None:
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")
