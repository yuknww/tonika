"""Сервис событий: создание, серии, обновление, отмена, объявления команде.

Наружу отдаёт только Pydantic-схемы `app.schemas.event`. Назначения и статусы участия —
`assignment_service` (отсюда берём только мапперы). Уведомления и realtime — через
опциональные `notifier`/`realtime` в конструкторе (в тестах и скриптах их нет).
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError
from app.core.logging import swallow_side_effect
from app.models.enums import EventType
from app.models.event import Event
from app.models.user import User
from app.realtime.builders import event_cancelled_event, event_updated_event
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, team_repo
from app.schemas.common import QueuedRead
from app.schemas.event import (
    EventCreate,
    EventDetailRead,
    EventRead,
    EventUpdate,
    SeriesCreate,
)
from app.schemas.notification import NotifyRequest
from app.services.assignment_service import assignment_to_read, roles_by_assignment
from app.services.notification_service import NotificationService

logger = logging.getLogger(__name__)

# Кому и с какими функциями сообщить об отмене: (user_id, названия функций).
_CancellationNotice = tuple[uuid.UUID, list[str]]


class EventService:
    """Бизнес-логика событий команды."""

    def __init__(
        self,
        db: AsyncSession,
        notifier: NotificationService,
        realtime: RealtimePublisher | None = None,
    ) -> None:
        self._db = db
        self._notifier = notifier
        self._realtime = realtime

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
        roles = await roles_by_assignment(self._db, [a.id for a in assignments])
        return EventDetailRead(
            **EventRead.model_validate(event).model_dump(),
            assignments=[assignment_to_read(a, roles.get(a.id, [])) for a in assignments],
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
        if "type" in data or "service_event_id" in data:
            await self._validate_rehearsal_link(
                team_id=team_id,
                type_=data.get("type", event.type),
                service_event_id=data.get("service_event_id", event.service_event_id),
            )
        for key, value in data.items():
            setattr(event, key, value)
        await self._db.commit()
        await self._db.refresh(event)
        if self._realtime is not None:
            rt_event = event_updated_event(
                team_id=team_id, event_id=event.id, event_title=event.title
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
        notices = await self._cancellation_notices(team_id=team_id, event_id=event_id)

        await event_repo.delete_event(self._db, event=event)
        await self._db.commit()

        if self._realtime is not None:
            with swallow_side_effect(
                logger,
                "Не удалось опубликовать событие об отмене служения",
                team_id=str(team_id),
                event_id=str(event_id),
            ):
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

    async def announce(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID, payload: NotifyRequest
    ) -> QueuedRead:
        """Ставит в очередь объявление команде о событии (групповой чат).

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        await self._notifier.announce(
            team_id=team_id,
            event_id=event_id,
            announce_kind=payload.announce_kind or "event_created",
            text=payload.text,
        )
        return QueuedRead()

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

    async def _cancellation_notices(
        self, *, team_id: uuid.UUID, event_id: uuid.UUID
    ) -> list[_CancellationNotice]:
        """Кому сообщить об отмене: назначенные участники и названия их функций."""
        rows = await event_repo.list_assignments_with_members(self._db, event_id=event_id)
        if not rows:
            return []
        roles = await roles_by_assignment(self._db, [a.id for a, _m, _u in rows])
        team_roles = await team_repo.list_roles(self._db, team_id=team_id, include_archived=True)
        role_name_by_id = {r.id: r.name for r in team_roles}
        return [
            (
                membership.user_id,
                [role_name_by_id.get(r.team_role_id, "—") for r in roles.get(a.id, [])],
            )
            for a, membership, _user in rows
        ]

    async def _notify_cancelled(
        self, *, team_id: uuid.UUID, event: Event, notices: list[_CancellationNotice]
    ) -> int:
        """Ставит уведомления об отмене в очередь; возвращает число успешно поставленных."""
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

    async def _require_event(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> Event:
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")
        return event
