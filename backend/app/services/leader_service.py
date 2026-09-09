"""Сервис экрана лидера: участники, явка, кандидаты на замену, состав служения.

Realtime-события об изменении ролей и удалении участника публикуются отсюда
(опциональный `realtime` в конструкторе), а не из роутера.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import has_min_access, has_permission
from app.models.enums import AccessLevel, EventAssignmentStatus, MembershipRoleKind
from app.models.membership import Membership
from app.realtime.builders import (
    membership_removed_event,
    membership_roles_changed_event,
)
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, membership_repo, team_repo
from app.schemas.leader import (
    CompositionRoleRead,
    CoverageAssignmentRead,
    CoverageRead,
    EventCompositionRead,
    EventCompositionUpdate,
    MemberRead,
    MemberRoleRead,
    MemberRolesUpdate,
    RoleCoverageRead,
    SubstituteRead,
)

logger = logging.getLogger(__name__)


class LeaderService:
    """Агрегации для лидера: явка, незакрытые функции, замены."""

    def __init__(self, db: AsyncSession, realtime: RealtimePublisher | None = None) -> None:
        self._db = db
        self._realtime = realtime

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

    async def get_member(self, *, team_id: uuid.UUID, membership_id: uuid.UUID) -> MemberRead:
        """Возвращает одного участника команды.

        Raises:
            NotFoundError: участник не найден в этой команде.
        """
        row = await membership_repo.get_member_with_user(self._db, membership_id=membership_id)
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

    async def update_member_roles(
        self,
        *,
        team_id: uuid.UUID,
        membership_id: uuid.UUID,
        body: MemberRolesUpdate,
        actor: Membership,
    ) -> MemberRead:
        """Заменяет функции участника. Self-service или leader+ (с ограничениями).

        Raises:
            NotFoundError: участник не найден в команде.
            PermissionDeniedError: нет прав редактировать этого участника.
            ValidationError: некорректные team_role_id или kind.
        """
        row = await membership_repo.get_member_with_user(self._db, membership_id=membership_id)
        if row is None or row[0].team_id != team_id:
            raise NotFoundError("Участник не найден в этой команде")
        target, _user = row

        self._ensure_can_edit_member_roles(actor=actor, target=target)
        role_rows = await self._validate_role_updates(team_id=team_id, body=body)

        await membership_repo.replace_membership_roles(
            self._db,
            membership_id=membership_id,
            roles=role_rows,
        )
        await self._db.commit()

        if self._realtime is not None:
            rt_event = membership_roles_changed_event(
                team_id=team_id,
                membership_id=membership_id,
                user_id=target.user_id,
                team_name=await self._team_name(team_id),
                actor_user_id=actor.user_id if actor.user_id != target.user_id else None,
            )
            await self._realtime.publish_to_user(target.user_id, rt_event)
            if actor.user_id != target.user_id:
                await self._realtime.publish_to_team(
                    team_id, rt_event, exclude_user_id=actor.user_id
                )

        return await self.get_member(team_id=team_id, membership_id=membership_id)

    async def remove_member(
        self,
        *,
        team_id: uuid.UUID,
        membership_id: uuid.UUID,
        actor: Membership,
    ) -> None:
        """Удаляет участника из команды (hard delete).

        Self-leave: member/song_editor могут удалить только себя.
        Leader+: удаление других по матрице прав (см. permissions.md).

        Raises:
            NotFoundError: участник не найден в команде.
            PermissionDeniedError: нет прав удалить этого участника.
        """
        row = await membership_repo.get_member_with_user(self._db, membership_id=membership_id)
        if row is None or row[0].team_id != team_id:
            raise NotFoundError("Участник не найден в этой команде")
        target, user = row

        self._ensure_can_remove_member(actor=actor, target=target)

        usage = await team_repo.get_usage(self._db, team_id=team_id)
        if usage is not None and usage.member_count > 0:
            usage.member_count -= 1

        await membership_repo.delete_membership(self._db, membership=target)
        await self._db.commit()

        if self._realtime is not None:
            rt_event = membership_removed_event(
                team_id=team_id,
                membership_id=membership_id,
                user_id=user.id,
                member_name=user.display_name,
                team_name=await self._team_name(team_id),
                actor_user_id=actor.user_id if actor.user_id != user.id else None,
            )
            await self._realtime.publish_to_user(user.id, rt_event)
            await self._realtime.publish_to_team(team_id, rt_event, exclude_user_id=actor.user_id)

        logger.info(
            "Участник удалён из команды",
            extra={
                "team_id": str(team_id),
                "membership_id": str(membership_id),
                "user_id": str(user.id),
                "actor_membership_id": str(actor.id),
            },
        )

    async def _team_name(self, team_id: uuid.UUID) -> str:
        """Название команды для текста realtime-события."""
        team = await team_repo.get_by_id(self._db, team_id=team_id)
        return team.name if team else "Команда"

    def _ensure_can_remove_member(self, *, actor: Membership, target: Membership) -> None:
        """Проверяет право удалить участника из команды."""
        actor_level = AccessLevel(actor.access_level)
        target_level = AccessLevel(target.access_level)
        is_self = actor.id == target.id

        if is_self:
            if target_level in {AccessLevel.OWNER, AccessLevel.LEADER}:
                raise PermissionDeniedError(
                    "Владелец и модератор не могут покинуть команду через этот способ"
                )
            if actor_level in {AccessLevel.MEMBER, AccessLevel.SONG_EDITOR}:
                return
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")

        if not has_permission(actor_level, "member.remove"):
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")

        if target_level in {AccessLevel.OWNER, AccessLevel.LEADER}:
            if actor_level != AccessLevel.OWNER:
                raise PermissionDeniedError("Нельзя удалить владельца или модератора")

    def _ensure_can_edit_member_roles(self, *, actor: Membership, target: Membership) -> None:
        """Проверяет право редактировать функции целевого участника."""
        actor_level = AccessLevel(actor.access_level)
        is_self = actor.id == target.id

        if is_self:
            if not has_min_access(actor_level, AccessLevel.MEMBER):
                raise PermissionDeniedError("Недостаточно прав для выполнения действия")
            return

        if not has_min_access(actor_level, AccessLevel.LEADER):
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")

        target_level = AccessLevel(target.access_level)
        if target_level in {AccessLevel.OWNER, AccessLevel.LEADER}:
            if actor_level != AccessLevel.OWNER:
                raise PermissionDeniedError("Нельзя редактировать функции владельца или модератора")

    async def _validate_role_updates(
        self, *, team_id: uuid.UUID, body: MemberRolesUpdate
    ) -> list[tuple[uuid.UUID, str, bool, bool]]:
        """Проверяет team_role_id и kind; возвращает нормализованный список."""
        team_roles = await team_repo.list_roles(self._db, team_id=team_id)
        valid_ids = {role.id for role in team_roles}
        allowed_kinds = {MembershipRoleKind.PRIMARY, MembershipRoleKind.SECONDARY}
        seen: set[uuid.UUID] = set()
        normalized: list[tuple[uuid.UUID, str, bool, bool]] = []

        for item in body.roles:
            if item.team_role_id in seen:
                raise ValidationError("Дублирующаяся функция в списке")
            seen.add(item.team_role_id)
            if item.team_role_id not in valid_ids:
                raise ValidationError("Функция не принадлежит этой команде")
            if item.kind not in allowed_kinds:
                raise ValidationError("Недопустимый тип функции (kind)")
            normalized.append(
                (
                    item.team_role_id,
                    item.kind,
                    item.can_substitute,
                    item.is_available,
                )
            )

        primary_count = sum(1 for row in normalized if row[1] == MembershipRoleKind.PRIMARY)
        if primary_count > 1:
            raise ValidationError("Может быть только одна основная функция")
        if normalized and primary_count == 0:
            first = normalized[0]
            normalized[0] = (first[0], MembershipRoleKind.PRIMARY, first[2], first[3])

        return normalized

    async def _resolve_expected_roles(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID
    ) -> tuple[dict[uuid.UUID, int], bool]:
        """Возвращает ожидаемый состав: {team_role_id: required_count}, is_custom."""
        overrides = await event_repo.list_required_roles(self._db, event_id=event_id)
        if overrides:
            return {row.team_role_id: row.required_count for row in overrides}, True

        team_roles = await team_repo.list_roles(self._db, team_id=team_id)
        return {role.id: 1 for role in team_roles}, False

    async def get_composition(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID
    ) -> EventCompositionRead:
        """Возвращает состав служения (дефолт или кастомный оверрайд).

        Raises:
            NotFoundError: событие не найдено.
        """
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        expected, is_custom = await self._resolve_expected_roles(team_id=team_id, event_id=event_id)
        team_roles = await team_repo.list_roles(self._db, team_id=team_id, include_archived=True)
        role_name_by_id = {r.id: r.name for r in team_roles}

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
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        if not body.roles:
            await event_repo.replace_required_roles(self._db, event_id=event_id, rows=[])
            await self._db.commit()
            return await self.get_composition(team_id=team_id, event_id=event_id)

        team_roles = await team_repo.list_roles(self._db, team_id=team_id, include_archived=True)
        valid_ids = {role.id for role in team_roles}
        seen: set[uuid.UUID] = set()
        rows: list[tuple[uuid.UUID, int]] = []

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
        """Возвращает сводку явки события.

        Raises:
            NotFoundError: событие не найдено.
        """
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        rows = await event_repo.list_assignments_with_members(self._db, event_id=event_id)
        assignment_ids = [a.id for a, _, _ in rows]
        role_rows = await event_repo.list_assignment_roles(self._db, assignment_ids=assignment_ids)
        team_roles = await team_repo.list_roles(self._db, team_id=team_id, include_archived=True)
        role_name_by_id = {r.id: r.name for r in team_roles}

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

        all_role_ids = set(expected.keys()) | set(assigned_per_role.keys())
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
            for rid in all_role_ids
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
