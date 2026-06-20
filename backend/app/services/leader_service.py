"""Сервис экрана лидера: участники, явка, кандидаты на замену, главный экран."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.models.enums import EventAssignmentStatus
from app.repositories import event_repo, membership_repo, team_repo
from app.schemas.event import EventRead
from app.schemas.leader import (
    CoverageAssignmentRead,
    CoverageRead,
    LeaderHomeRead,
    MemberRead,
    MemberRoleRead,
    RoleCoverageRead,
    SubstituteRead,
)


class LeaderService:
    """Агрегации для лидера: явка, незакрытые функции, замены."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def _roles_by_membership(
        self, *, team_id: uuid.UUID
    ) -> dict[uuid.UUID, list[MemberRoleRead]]:
        rows = await membership_repo.list_member_roles(self._db, team_id=team_id)
        result: dict[uuid.UUID, list[MemberRoleRead]] = {}
        for membership_id, team_role_id, name, kind, can_sub, is_avail in rows:
            result.setdefault(membership_id, []).append(
                MemberRoleRead(
                    team_role_id=team_role_id,
                    name=name,
                    kind=kind,
                    can_substitute=can_sub,
                    is_available=is_avail,
                )
            )
        return result

    async def list_members(self, *, team_id: uuid.UUID) -> list[MemberRead]:
        """Возвращает участников команды с функциями и last_served_at."""
        members = await membership_repo.list_members(self._db, team_id=team_id)
        roles_map = await self._roles_by_membership(team_id=team_id)
        return [
            MemberRead(
                membership_id=m.id,
                user_id=u.id,
                display_name=u.display_name,
                avatar_url=u.avatar_url,
                access_level=m.access_level,
                is_active=m.is_active,
                last_served_at=m.last_served_at,
                roles=roles_map.get(m.id, []),
            )
            for m, u in members
        ]

    async def get_member(
        self, *, team_id: uuid.UUID, membership_id: uuid.UUID
    ) -> MemberRead:
        """Возвращает одного участника команды.

        Raises:
            NotFoundError: участник не найден в этой команде.
        """
        row = await membership_repo.get_member_with_user(
            self._db, membership_id=membership_id
        )
        if row is None or row[0].team_id != team_id:
            raise NotFoundError("Участник не найден в этой команде")
        membership, user = row
        roles_map = await self._roles_by_membership(team_id=team_id)
        return MemberRead(
            membership_id=membership.id,
            user_id=user.id,
            display_name=user.display_name,
            avatar_url=user.avatar_url,
            access_level=membership.access_level,
            is_active=membership.is_active,
            last_served_at=membership.last_served_at,
            roles=roles_map.get(membership.id, []),
        )

    async def coverage(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID
    ) -> CoverageRead:
        """Возвращает сводку явки события.

        Raises:
            NotFoundError: событие не найдено.
        """
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        rows = await event_repo.list_assignments_with_members(
            self._db, event_id=event_id
        )
        assignment_ids = [a.id for a, _, _ in rows]
        role_rows = await event_repo.list_assignment_roles(
            self._db, assignment_ids=assignment_ids
        )
        team_roles = await team_repo.list_roles(
            self._db, team_id=team_id, include_archived=True
        )
        role_name_by_id = {r.id: r.name for r in team_roles}

        roles_by_assignment: dict[uuid.UUID, list[uuid.UUID]] = {}
        for role in role_rows:
            roles_by_assignment.setdefault(role.assignment_id, []).append(
                role.team_role_id
            )

        counts = {status.value: 0 for status in EventAssignmentStatus}
        assignments_out: list[CoverageAssignmentRead] = []
        unconfirmed: list[str] = []
        # Покрытие функций: assigned / confirmed по каждой team_role.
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
                    role_names=[
                        role_name_by_id.get(rid, "—") for rid in role_ids
                    ],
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
                assigned_count=assigned_per_role[rid],
                confirmed_count=confirmed_per_role.get(rid, 0),
                is_closed=confirmed_per_role.get(rid, 0) > 0,
            )
            for rid in assigned_per_role
        ]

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
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        members = await membership_repo.list_members(self._db, team_id=team_id)
        roles_map = await self._roles_by_membership(team_id=team_id)
        assigned_ids = set(
            await event_repo.list_assigned_membership_ids(self._db, event_id=event_id)
        )

        candidates: list[SubstituteRead] = []
        for membership, user in members:
            if not membership.is_active or membership.id in assigned_ids:
                continue
            roles = roles_map.get(membership.id, [])
            available = [r for r in roles if r.is_available]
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

    async def leader_home(self, *, team_id: uuid.UUID) -> LeaderHomeRead:
        """Главный экран лидера: ближайшее событие и сводка явки по нему."""
        now = datetime.now(UTC)
        event = await event_repo.get_next_event(self._db, team_id=team_id, now=now)
        if event is None:
            return LeaderHomeRead(event=None, coverage=None)
        coverage = await self.coverage(team_id=team_id, event_id=event.id)
        return LeaderHomeRead(
            event=EventRead.model_validate(event), coverage=coverage
        )
