"""Pydantic-схемы личного кросс-командного главного экрана участника (`/me/home`).

Все карточки помечены своей командой (`team_id`/`team_name`), так как экран
агрегирует данные по ВСЕМ активным членствам пользователя сразу.
"""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class MeEventRead(BaseModel):
    """Предстоящее событие участника в контексте конкретной команды.

    Используется для «ближайшего» служения и для блока «моя неделя».
    """

    event_id: UUID
    team_id: UUID
    team_name: str
    title: str
    type: str | None = None
    # Родительское служение (только для репетиции).
    service_event_id: UUID | None = None
    service_datetime: datetime
    soundcheck_datetime: datetime | None = None
    location: str | None = None
    # Мой статус участия на этом событии: going/declined/maybe/pending.
    my_status: str
    # Мои функции на событии (event_role) — названия team_role.
    my_role_names: list[str] = Field(default_factory=list)
    # Сколько песен в сет-листе события.
    song_count: int = 0


class MePendingRead(BaseModel):
    """Назначение, ожидающее моего ответа («ждёт ответа»), с пометкой команды."""

    assignment_id: UUID
    event_id: UUID
    team_id: UUID
    team_name: str
    title: str
    type: str | None = None
    service_datetime: datetime
    soundcheck_datetime: datetime | None = None
    my_role_names: list[str] = Field(default_factory=list)
    status: str


class MeToLearnRead(BaseModel):
    """Материал «что разобрать» по моей функции (кросс-командно), с песней и командой."""

    material_id: UUID
    song_id: UUID
    song_title: str
    team_id: UUID
    team_name: str
    kind: str
    title: str
    # Функция, под которую материал (None — общий материал команды).
    role_name: str | None = None
    # Мой прогресс по материалу: not_opened/opened/viewed/done.
    progress: str


class MeHomeRead(BaseModel):
    """Личный кросс-командный главный экран участника.

    Собирает по всем активным членствам: ближайшее служение, ожидающие ответа
    назначения, «мою неделю» и материалы «что разобрать».
    """

    next_event: MeEventRead | None = None
    pending: list[MePendingRead] = Field(default_factory=list)
    week: list[MeEventRead] = Field(default_factory=list)
    to_learn: list[MeToLearnRead] = Field(default_factory=list)
