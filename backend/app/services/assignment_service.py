"""Сервис назначений на служение: назначить участника, снять, сменить статус, напомнить.

Доменный сервис вокруг `EventAssignment`. Само событие (создание, серии, отмена) —
`event_service`; состав и покрытие — `event_composition_service`. Наружу отдаёт
`AssignmentRead`/`QueuedRead`. Уведомления и realtime — через опциональные `notifier`/`realtime`.
Модульные функции `apply_status_change`, `assignment_to_read`, `roles_by_assignment`
переиспользуют Telegram-бот и `event_service`.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError, PermissionDeniedError
from app.core.logging import swallow_side_effect
from app.core.permissions import has_permission
from app.models.enums import AccessLevel, EventAssignmentStatus
from app.models.event import Event, EventAssignment, EventAssignmentRole
from app.models.user import User
from app.realtime.assignment_events import (
    publish_assignment_created,
    publish_assignment_status_changed,
)
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, membership_repo, team_repo
from app.schemas.common import QueuedRead
from app.schemas.event import (
    AssignmentCreate,
    AssignmentRead,
    AssignmentRoleRead,
    AssignmentStatusUpdate,
)
from app.services.notification_service import NotificationService

logger = logging.getLogger(__name__)

# Статусы, означающие отказ от ранее данного согласия.
_WITHDRAWN_STATUSES = {EventAssignmentStatus.DECLINED, EventAssignmentStatus.MAYBE}


def apply_status_change(
    assignment: EventAssignment,
    *,
    new_status: str,
    comment: str | None,
) -> bool:
    """Применяет смену статуса к назначению (без commit).

    Общая логика для API и Telegram-бота. Возвращает True, если это «откат
    согласия» (`confirmed` → `declined`/`maybe`) — повод уведомить лидера.

    Raises:
        ConflictError: недопустимое значение статуса.
    """
    if new_status not in set(EventAssignmentStatus):
        raise ConflictError("Недопустимый статус участия")

    was_confirmed = assignment.status == EventAssignmentStatus.CONFIRMED
    is_withdrawn = was_confirmed and EventAssignmentStatus(new_status) in _WITHDRAWN_STATUSES

    assignment.status = new_status
    if comment is not None:
        assignment.comment = comment
    assignment.responded_at = datetime.now(UTC)
    return is_withdrawn


def assignment_to_read(
    assignment: EventAssignment, roles: list[EventAssignmentRole]
) -> AssignmentRead:
    """Собирает схему назначения из ORM-строки и её функций на событии."""
    return AssignmentRead(
        id=assignment.id,
        event_id=assignment.event_id,
        membership_id=assignment.membership_id,
        status=assignment.status,
        comment=assignment.comment,
        responded_at=assignment.responded_at,
        roles=[AssignmentRoleRead(id=r.id, team_role_id=r.team_role_id) for r in roles],
    )


async def roles_by_assignment(
    db: AsyncSession, assignment_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[EventAssignmentRole]]:
    """Функции на событии, сгруппированные по назначению."""
    if not assignment_ids:
        return {}
    roles = await event_repo.list_assignment_roles(db, assignment_ids=assignment_ids)
    grouped: dict[uuid.UUID, list[EventAssignmentRole]] = {}
    for role in roles:
        grouped.setdefault(role.assignment_id, []).append(role)
    return grouped


class AssignmentService:
    """Назначения участников на событие и их статусы участия."""

    def __init__(
        self,
        db: AsyncSession,
        notifier: NotificationService,
        realtime: RealtimePublisher | None = None,
    ) -> None:
        self._db = db
        self._notifier = notifier
        self._realtime = realtime

    async def create_assignment(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        creator: User,
        payload: AssignmentCreate,
    ) -> AssignmentRead:
        """Назначает участника на событие с набором функций.

        Raises:
            NotFoundError: событие/участник/функция не найдены.
            ConflictError: участник уже назначен на это событие.
        """
        await self._require_event(team_id=team_id, event_id=event_id)

        membership = await membership_repo.get_by_id(self._db, membership_id=payload.membership_id)
        if membership is None or membership.team_id != team_id:
            raise NotFoundError("Участник не найден в этой команде")

        existing = await event_repo.get_assignment(
            self._db, event_id=event_id, membership_id=payload.membership_id
        )
        if existing is not None:
            raise ConflictError("Участник уже назначен на это событие")

        assignment = await event_repo.create_assignment(
            self._db,
            event_id=event_id,
            membership_id=payload.membership_id,
            created_by=creator.id,
        )

        roles: list[EventAssignmentRole] = []
        for team_role_id in dict.fromkeys(payload.team_role_ids):
            role = await team_repo.get_role(self._db, team_id=team_id, role_id=team_role_id)
            if role is None:
                raise NotFoundError("Функция команды не найдена")
            roles.append(
                await event_repo.add_assignment_role(
                    self._db, assignment_id=assignment.id, team_role_id=team_role_id
                )
            )

        await self._db.commit()
        await self._db.refresh(assignment)

        effect_context = {
            "team_id": str(team_id),
            "event_id": str(event_id),
            "assignment_id": str(assignment.id),
        }
        with swallow_side_effect(
            logger, "Не удалось поставить уведомление о назначении", **effect_context
        ):
            await self._notifier.assignment_created(
                team_id=team_id, event_id=event_id, assignment_id=assignment.id
            )

        if self._realtime is not None:
            with swallow_side_effect(
                logger, "Не удалось опубликовать событие о назначении", **effect_context
            ):
                await publish_assignment_created(
                    self._db,
                    self._realtime,
                    team_id=team_id,
                    event_id=event_id,
                    assignment_id=assignment.id,
                )

        return assignment_to_read(assignment, roles)

    async def delete_assignment(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        assignment_id: uuid.UUID,
    ) -> None:
        """Удаляет назначение участника.

        Raises:
            NotFoundError: назначение не найдено.
        """
        assignment = await self._require_assignment(
            team_id=team_id, event_id=event_id, assignment_id=assignment_id
        )
        await event_repo.delete_assignment(self._db, assignment=assignment)
        await self._db.commit()

    async def set_status(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        assignment_id: uuid.UUID,
        actor: User,
        actor_membership_access: str,
        actor_membership_id: uuid.UUID,
        payload: AssignmentStatusUpdate,
    ) -> AssignmentRead:
        """Меняет статус участия. Менять может сам участник или лидер.

        Raises:
            NotFoundError: назначение не найдено.
            PermissionDeniedError: не свой статус и нет права assignment.manage.
            ConflictError: недопустимое значение статуса.
        """
        assignment = await self._require_assignment(
            team_id=team_id, event_id=event_id, assignment_id=assignment_id
        )

        is_self = assignment.membership_id == actor_membership_id
        can_manage = has_permission(AccessLevel(actor_membership_access), "assignment.manage")
        if not is_self and not can_manage:
            raise PermissionDeniedError("Менять статус может сам участник или лидер")

        withdrawn = apply_status_change(
            assignment, new_status=payload.status, comment=payload.comment
        )

        await self._db.commit()
        await self._db.refresh(assignment)

        effect_context = {
            "team_id": str(team_id),
            "event_id": str(event_id),
            "assignment_id": str(assignment.id),
        }
        with swallow_side_effect(
            logger, "Не удалось поставить уведомление о смене статуса", **effect_context
        ):
            if withdrawn:
                await self._notifier.assignment_withdrawn(
                    team_id=team_id, event_id=event_id, assignment_id=assignment.id
                )
            await self._notifier.assignment_status_sync(
                team_id=team_id, event_id=event_id, assignment_id=assignment.id
            )

        if self._realtime is not None:
            with swallow_side_effect(
                logger, "Не удалось опубликовать событие о смене статуса", **effect_context
            ):
                await publish_assignment_status_changed(
                    self._db,
                    self._realtime,
                    team_id=team_id,
                    event_id=event_id,
                    assignment_id=assignment.id,
                    withdrawn=withdrawn,
                    actor_user_id=actor.id,
                )

        roles = await event_repo.list_assignment_roles(self._db, assignment_ids=[assignment.id])
        logger.info(
            "Статус участия обновлён",
            extra={
                "event_id": str(event_id),
                "assignment_id": str(assignment_id),
                "status": payload.status,
                "by_user_id": str(actor.id),
            },
        )
        return assignment_to_read(assignment, roles)

    async def remind_unconfirmed(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> QueuedRead:
        """Ставит в очередь напоминание участникам, не ответившим на назначение.

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        await self._notifier.remind_unconfirmed(team_id=team_id, event_id=event_id)
        return QueuedRead()

    async def _require_event(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> Event:
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")
        return event

    async def _require_assignment(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        assignment_id: uuid.UUID,
    ) -> EventAssignment:
        await self._require_event(team_id=team_id, event_id=event_id)
        assignment = await event_repo.get_assignment_by_id(self._db, assignment_id=assignment_id)
        if assignment is None or assignment.event_id != event_id:
            raise NotFoundError("Назначение не найдено")
        return assignment
