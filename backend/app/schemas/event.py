"""Pydantic-схемы событий, назначений и генерации серий."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class EventCreate(BaseModel):
    """Создание события.

    Для репетиции (`type='rehearsal'`) обязателен `service_event_id` —
    ссылка на родительское служение; для служения он должен отсутствовать.
    """

    title: str = Field(min_length=1, max_length=160)
    type: str | None = Field(default=None, max_length=40)
    # Родительское служение (только для репетиции).
    service_event_id: UUID | None = None
    service_datetime: datetime
    # Саундчек — в день служения (раньше него). Опционально.
    soundcheck_datetime: datetime | None = None
    location: str | None = Field(default=None, max_length=200)
    notes: str | None = None


class EventUpdate(BaseModel):
    """Частичное обновление события (только переданные поля)."""

    title: str | None = Field(default=None, min_length=1, max_length=160)
    type: str | None = Field(default=None, max_length=40)
    service_event_id: UUID | None = None
    service_datetime: datetime | None = None
    soundcheck_datetime: datetime | None = None
    location: str | None = Field(default=None, max_length=200)
    notes: str | None = None


class EventRead(BaseModel):
    """Краткое представление события (список и создание)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    team_id: UUID
    series_id: UUID | None = None
    # Родительское служение (только для репетиции).
    service_event_id: UUID | None = None
    title: str
    type: str | None = None
    service_datetime: datetime
    soundcheck_datetime: datetime | None = None
    location: str | None = None
    notes: str | None = None
    created_at: datetime


class AssignmentRoleRead(BaseModel):
    """Функция участника на событии."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    team_role_id: UUID


class AssignmentRead(BaseModel):
    """Назначение участника на событие со статусом участия."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    event_id: UUID
    membership_id: UUID
    status: str
    comment: str | None = None
    responded_at: datetime | None = None
    roles: list[AssignmentRoleRead] = Field(default_factory=list)


class EventDetailRead(EventRead):
    """Детальное представление события с назначениями."""

    assignments: list[AssignmentRead] = Field(default_factory=list)


class AssignmentCreate(BaseModel):
    """Назначение участника на событие с набором функций."""

    membership_id: UUID
    team_role_ids: list[UUID] = Field(default_factory=list)


class AssignmentStatusUpdate(BaseModel):
    """Изменение статуса участия (и комментария)."""

    status: str
    comment: str | None = None


class SeriesCreate(BaseModel):
    """Генерация серии повторяющихся событий вперёд.

    Простая генерация (не «живое» RRULE): создаём `count` событий с шагом
    `interval_days`, начиная с `first_service_datetime`.
    """

    title: str = Field(min_length=1, max_length=160)
    type: str | None = Field(default=None, max_length=40)
    first_service_datetime: datetime
    interval_days: int = Field(default=7, ge=1, le=366)
    count: int = Field(ge=1, le=52)
    location: str | None = Field(default=None, max_length=200)
    # Саундчек в день служения: сдвиг в минутах от служения (только в пределах суток назад).
    soundcheck_offset_minutes: int | None = Field(default=None, ge=-1439, le=0)
    # TODO: генерация связанных репетиций для серий (репетиция теперь отдельное событие).
