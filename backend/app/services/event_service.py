"""Сервис событий: создание, серии, назначения и статусы участия.

Наружу отдаёт только Pydantic-схемы `app.schemas.event`. Уведомления и realtime —
через опциональные `notifier`/`realtime` в конструкторе (в тестах и скриптах их нет).
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError, PermissionDeniedError
from app.core.permissions import has_permission
from app.models.enums import AccessLevel, EventAssignmentStatus, EventType
from app.models.event import Event, EventAssignment, EventAssignmentRole
from app.models.user import User
from app.realtime.assignment_events import (
    publish_assignment_created,
    publish_assignment_status_changed,
)
from app.realtime.builders import event_cancelled_event, event_updated_event
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, membership_repo, team_repo
from app.schemas.common import QueuedRead
from app.schemas.event import (
    AssignmentCreate,
    AssignmentRead,
    AssignmentRoleRead,
    AssignmentStatusUpdate,
    EventCreate,
    EventDetailRead,
    EventRead,
    EventUpdate,
    SeriesCreate,
)
from app.schemas.notification import NotifyRequest
from app.services.notification_service import NotificationService

logger = logging.getLogger(__name__)

# Статусы, означающие отказ от ранее данного согласия.
_WITHDRAWN_STATUSES = {EventAssignmentStatus.DECLINED, EventAssignmentStatus.MAYBE}

# Кому и с какими функциями сообщить об отмене: (user_id, названия функций).
_CancellationNotice = tuple[uuid.UUID, list[str]]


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


class EventService:
    """Бизнес-логика событий и участия."""

    def __init__(
        self,
        db: AsyncSession,
        notifier: NotificationService | None = None,
        realtime: RealtimePublisher | None = None,
    ) -> None:
        self._db = db
        self._notifier = notifier
        self._realtime = realtime

    async def _validate_rehearsal_link(
        self,
        *,
        team_id: uuid.UUID,
        type_: str | None,
        service_event_id: uuid.UUID | None,
    ) -> None:
        """Проверяет согласованность типа события и ссылки на служение.

        Репетиция обязана ссылаться на служение той же команды; служение —
        не иметь ссылки.

        Raises:
            ConflictError: нарушена согласованность типа и `service_event_id`.
            NotFoundError: указанное служение не найдено в команде.
        """
        if type_ == EventType.REHEARSAL:
            if service_event_id is None:
                raise ConflictError("Для репетиции нужно указать служение (service_event_id)")
            parent = await event_repo.get_by_id(
                self._db, team_id=team_id, event_id=service_event_id
            )
            if parent is None:
                raise NotFoundError("Связанное служение не найдено")
            if parent.type == EventType.REHEARSAL:
                raise ConflictError("Репетицию нельзя привязать к другой репетиции")
        elif service_event_id is not None:
            raise ConflictError("service_event_id допустим только для репетиции")

    async def create_event(
        self,
        *,
        team_id: uuid.UUID,
        creator: User,
        payload: EventCreate,
    ) -> EventRead:
        """Создаёт событие команды (служение или связанную репетицию)."""
        await self._validate_rehearsal_link(
            team_id=team_id,
            type_=payload.type,
            service_event_id=payload.service_event_id,
        )
        event = await event_repo.create_event(
            self._db,
            team_id=team_id,
            title=payload.title,
            type_=payload.type,
            service_datetime=payload.service_datetime,
            soundcheck_datetime=payload.soundcheck_datetime,
            location=payload.location,
            notes=payload.notes,
            created_by=creator.id,
            service_event_id=payload.service_event_id,
        )
        await self._db.commit()
        await self._db.refresh(event)
        logger.info("Событие создано", extra={"team_id": str(team_id), "event_id": str(event.id)})
        return EventRead.model_validate(event)

    async def create_series(
        self,
        *,
        team_id: uuid.UUID,
        creator: User,
        payload: SeriesCreate,
    ) -> list[EventRead]:
        """Генерирует серию из `count` событий с шагом `interval_days`."""
        rule = {
            "interval_days": payload.interval_days,
            "count": payload.count,
            "first_service_datetime": payload.first_service_datetime.isoformat(),
            "soundcheck_offset_minutes": payload.soundcheck_offset_minutes,
        }
        series = await event_repo.create_series(
            self._db,
            team_id=team_id,
            rule=rule,
            created_by=creator.id,
        )

        events: list[Event] = []
        for index in range(payload.count):
            service_dt = payload.first_service_datetime + timedelta(
                days=payload.interval_days * index
            )
            soundcheck_dt: datetime | None = None
            if payload.soundcheck_offset_minutes is not None:
                soundcheck_dt = service_dt + timedelta(minutes=payload.soundcheck_offset_minutes)
            event = await event_repo.create_event(
                self._db,
                team_id=team_id,
                title=payload.title,
                type_=payload.type,
                service_datetime=service_dt,
                soundcheck_datetime=soundcheck_dt,
                location=payload.location,
                notes=None,
                created_by=creator.id,
                series_id=series.id,
            )
            events.append(event)

        await self._db.commit()
        for event in events:
            await self._db.refresh(event)
        logger.info(
            "Серия событий создана",
            extra={"team_id": str(team_id), "count": payload.count},
        )
        return [EventRead.model_validate(event) for event in events]

    async def list_events(self, *, team_id: uuid.UUID) -> list[EventRead]:
        """Возвращает события команды по дате служения."""
        events = await event_repo.list_for_team(self._db, team_id=team_id)
        return [EventRead.model_validate(event) for event in events]

    async def get_detail(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> EventDetailRead:
        """Возвращает событие с назначениями и их функциями.

        Raises:
            NotFoundError: событие не найдено.
        """
        event = await self._require_event(team_id=team_id, event_id=event_id)
        assignments = await event_repo.list_assignments(self._db, event_id=event_id)
        roles_by_assignment = await self._roles_by_assignment([a.id for a in assignments])
        return EventDetailRead(
            **EventRead.model_validate(event).model_dump(),
            assignments=[
                assignment_to_read(a, roles_by_assignment.get(a.id, [])) for a in assignments
            ],
        )

    async def update_event(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        payload: EventUpdate,
    ) -> EventRead:
        """Частично обновляет событие.

        Raises:
            NotFoundError: событие не найдено.
        """
        event = await self._require_event(team_id=team_id, event_id=event_id)
        data = payload.model_dump(exclude_unset=True)
        # Проверяем согласованность типа и ссылки на служение с учётом частичного апдейта.
        effective_type = data.get("type", event.type)
        effective_link = data.get("service_event_id", event.service_event_id)
        if "type" in data or "service_event_id" in data:
            await self._validate_rehearsal_link(
                team_id=team_id,
                type_=effective_type,
                service_event_id=effective_link,
            )
        for key, value in data.items():
            setattr(event, key, value)
        await self._db.commit()
        await self._db.refresh(event)
        if self._realtime is not None:
            rt_event = event_updated_event(
                team_id=team_id,
                event_id=event.id,
                event_title=event.title,
            )
            await self._realtime.publish_to_team(team_id, rt_event)
        return EventRead.model_validate(event)

    async def delete_event(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> None:
        """Удаляет будущее событие и уведомляет назначенных участников.

        Raises:
            NotFoundError: событие не найдено.
            ConflictError: служение уже прошло.
        """
        event = await self._require_event(team_id=team_id, event_id=event_id)
        if event.service_datetime <= datetime.now(UTC):
            raise ConflictError("Нельзя удалить прошедшее служение")

        # Снимок получателей — до удаления: после него назначений уже нет.
        notices: list[_CancellationNotice] = []
        if self._notifier is not None:
            notices = await self._cancellation_notices(team_id=team_id, event_id=event_id)

        await event_repo.delete_event(self._db, event=event)
        await self._db.commit()

        if self._realtime is not None:
            rt_event = event_cancelled_event(
                team_id=team_id, event_id=event_id, event_title=event.title
            )
            await self._realtime.publish_to_team(team_id, rt_event)

        notified = await self._notify_cancelled(team_id=team_id, event=event, notices=notices)
        logger.info(
            "Служение удалено",
            extra={
                "team_id": str(team_id),
                "event_id": str(event_id),
                "assignments_notified": notified,
            },
        )

    async def _cancellation_notices(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID
    ) -> list[_CancellationNotice]:
        """Кому сообщить об отмене: назначенные участники и названия их функций."""
        rows = await event_repo.list_assignments_with_members(self._db, event_id=event_id)
        if not rows:
            return []
        roles_by_assignment = await self._roles_by_assignment([a.id for a, _m, _u in rows])
        team_roles = await team_repo.list_roles(self._db, team_id=team_id, include_archived=True)
        role_name_by_id = {r.id: r.name for r in team_roles}
        return [
            (
                membership.user_id,
                [
                    role_name_by_id.get(r.team_role_id, "—")
                    for r in roles_by_assignment.get(a.id, [])
                ],
            )
            for a, membership, _user in rows
        ]

    async def _notify_cancelled(
        self, *, team_id: uuid.UUID, event: Event, notices: list[_CancellationNotice]
    ) -> int:
        """Ставит уведомления об отмене в очередь; возвращает число успешно поставленных."""
        if self._notifier is None:
            return 0
        notified = 0
        for user_id, role_names in notices:
            try:
                await self._notifier.event_cancelled(
                    team_id=team_id,
                    user_id=user_id,
                    event_title=event.title,
                    service_datetime=event.service_datetime.isoformat(),
                    role_names=role_names,
                )
                notified += 1
            except Exception:
                logger.exception(
                    "Не удалось поставить уведомление об отмене служения",
                    extra={
                        "team_id": str(team_id),
                        "event_id": str(event.id),
                        "user_id": str(user_id),
                    },
                )
        return notified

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
                    self._db,
                    assignment_id=assignment.id,
                    team_role_id=team_role_id,
                )
            )

        await self._db.commit()
        await self._db.refresh(assignment)

        if self._notifier is not None:
            await self._notifier.assignment_created(
                team_id=team_id, event_id=event_id, assignment_id=assignment.id
            )

        if self._realtime is not None:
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

        if withdrawn and self._notifier is not None:
            await self._notifier.assignment_withdrawn(
                team_id=team_id, event_id=event_id, assignment_id=assignment.id
            )

        if self._notifier is not None:
            await self._notifier.assignment_status_sync(
                team_id=team_id, event_id=event_id, assignment_id=assignment.id
            )

        if self._realtime is not None:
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

    async def announce(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID, payload: NotifyRequest
    ) -> QueuedRead:
        """Ставит в очередь объявление команде о событии (групповой чат).

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        await self._require_notifier().announce(
            team_id=team_id,
            event_id=event_id,
            announce_kind=payload.announce_kind or "event_created",
            text=payload.text,
        )
        return QueuedRead()

    async def remind_unconfirmed(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> QueuedRead:
        """Ставит в очередь напоминание участникам, не ответившим на назначение.

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        await self._require_notifier().remind_unconfirmed(team_id=team_id, event_id=event_id)
        return QueuedRead()

    def _require_notifier(self) -> NotificationService:
        """Очередь обязательна для явных рассылок; её отсутствие — ошибка wiring."""
        if self._notifier is None:
            raise RuntimeError("EventService создан без NotificationService")
        return self._notifier

    async def _roles_by_assignment(
        self, assignment_ids: list[uuid.UUID]
    ) -> dict[uuid.UUID, list[EventAssignmentRole]]:
        """Функции на событии, сгруппированные по назначению."""
        if not assignment_ids:
            return {}
        roles = await event_repo.list_assignment_roles(self._db, assignment_ids=assignment_ids)
        grouped: dict[uuid.UUID, list[EventAssignmentRole]] = {}
        for role in roles:
            grouped.setdefault(role.assignment_id, []).append(role)
        return grouped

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
