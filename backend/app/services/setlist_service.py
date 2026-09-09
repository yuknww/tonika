"""Сервис сет-листов: позиции, порядок, публикация и гостевой просмотр.

Наружу отдаёт только Pydantic-схемы `app.schemas.setlist`. Событие «сет-лист опубликован»
уходит в realtime отсюда (опциональный `realtime` в конструкторе).
"""

from __future__ import annotations

import logging
import secrets
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError
from app.models.setlist import Setlist, SetlistItem
from app.realtime.builders import setlist_published_event
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, setlist_repo, song_repo, team_repo
from app.schemas.setlist import (
    PublicSetlistItemRead,
    PublicSetlistRead,
    SetlistItemCreate,
    SetlistItemRead,
    SetlistItemUpdate,
    SetlistRead,
    SetlistUpdate,
)
from app.services import billing_service

logger = logging.getLogger(__name__)


class SetlistService:
    """Бизнес-логика сет-листа события."""

    def __init__(self, db: AsyncSession, realtime: RealtimePublisher | None = None) -> None:
        self._db = db
        self._realtime = realtime

    async def get_or_create(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
    ) -> SetlistRead:
        """Возвращает сет-лист события, создавая его при отсутствии.

        Raises:
            NotFoundError: событие не найдено.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        setlist = await setlist_repo.get_by_event(self._db, event_id=event_id)
        if setlist is None:
            setlist = await setlist_repo.create_setlist(self._db, event_id=event_id)
            await self._db.commit()
            await self._db.refresh(setlist)
        return await self._read(setlist)

    async def get_detail(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> SetlistRead:
        """Возвращает сет-лист события с позициями.

        Raises:
            NotFoundError: событие или сет-лист не найдены.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        setlist = await self._require_setlist(event_id=event_id)
        return await self._read(setlist)

    async def update_setlist(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        payload: SetlistUpdate,
    ) -> SetlistRead:
        """Обновляет метаданные сет-листа (заметки, публикация)."""
        await self._require_event(team_id=team_id, event_id=event_id)
        setlist = await self._require_setlist(event_id=event_id)
        data = payload.model_dump(exclude_unset=True)
        was_published = setlist.is_published
        if data.get("is_published") and setlist.public_token is None:
            setlist.public_token = secrets.token_urlsafe(16)
        for key, value in data.items():
            setattr(setlist, key, value)
        await self._db.commit()
        await self._db.refresh(setlist)

        if self._realtime is not None and not was_published and setlist.is_published:
            event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
            if event is not None:
                rt_event = setlist_published_event(
                    team_id=team_id,
                    event_id=event_id,
                    event_title=event.title,
                )
                await self._realtime.publish_to_team(team_id, rt_event)

        return await self._read(setlist)

    async def add_item(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        payload: SetlistItemCreate,
    ) -> SetlistItemRead:
        """Добавляет песню в конец сет-листа.

        Raises:
            NotFoundError: событие, сет-лист или песня не найдены.
        """
        await self._require_event(team_id=team_id, event_id=event_id)
        setlist = await self._require_setlist(event_id=event_id)

        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=payload.song_id)
        if song is None:
            raise NotFoundError("Песня не найдена в этой команде")
        await billing_service.require_song_unlocked(
            self._db, team_id=team_id, song_id=payload.song_id
        )

        position = await setlist_repo.next_position(self._db, setlist_id=setlist.id)
        item = await setlist_repo.create_item(
            self._db,
            setlist_id=setlist.id,
            song_id=payload.song_id,
            position=position,
            key=payload.key,
            bpm=payload.bpm,
            transition=payload.transition,
            notes=payload.notes,
        )
        await self._db.commit()
        await self._db.refresh(item)
        return SetlistItemRead.model_validate(item)

    async def update_item(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        item_id: uuid.UUID,
        payload: SetlistItemUpdate,
    ) -> SetlistItemRead:
        """Частично обновляет позицию сет-листа."""
        item = await self._require_item(team_id=team_id, event_id=event_id, item_id=item_id)
        data = payload.model_dump(exclude_unset=True)
        for key, value in data.items():
            setattr(item, key, value)
        await self._db.commit()
        await self._db.refresh(item)
        return SetlistItemRead.model_validate(item)

    async def delete_item(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        item_id: uuid.UUID,
    ) -> None:
        """Удаляет позицию сет-листа."""
        item = await self._require_item(team_id=team_id, event_id=event_id, item_id=item_id)
        await setlist_repo.delete_item(self._db, item=item)
        await self._db.commit()

    async def move_item(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        item_id: uuid.UUID,
        direction: str,
    ) -> SetlistRead:
        """Перемещает позицию вверх/вниз, меняя её местами с соседом.

        Raises:
            NotFoundError: позиция не найдена.
            ConflictError: позиция уже с краю.
        """
        item = await self._require_item(team_id=team_id, event_id=event_id, item_id=item_id)
        items = await setlist_repo.list_items(self._db, setlist_id=item.setlist_id)
        index = next(i for i, it in enumerate(items) if it.id == item.id)
        neighbor_index = index - 1 if direction == "up" else index + 1
        if neighbor_index < 0 or neighbor_index >= len(items):
            raise ConflictError("Позиция уже с краю")

        neighbor = items[neighbor_index]
        # Меняем позиции через временное значение, чтобы не нарушить UNIQUE(setlist_id, position).
        item_pos, neighbor_pos = item.position, neighbor.position
        item.position = -1
        await self._db.flush()
        neighbor.position = item_pos
        await self._db.flush()
        item.position = neighbor_pos
        await self._db.commit()

        setlist = await self._require_setlist(event_id=event_id)
        return await self._read(setlist)

    async def get_public(self, *, public_token: str) -> PublicSetlistRead:
        """Возвращает опубликованный сет-лист для гостевого просмотра.

        Raises:
            NotFoundError: токен не найден или сет-лист не опубликован.
        """
        setlist = await setlist_repo.get_by_public_token(self._db, public_token=public_token)
        if setlist is None:
            raise NotFoundError("Публичный сет-лист не найден")
        if not setlist.is_published:
            raise NotFoundError("Сет-лист не опубликован")

        event = await event_repo.get_by_id_only(self._db, event_id=setlist.event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

        team = await team_repo.get_by_id(self._db, team_id=event.team_id)
        if team is None:
            raise NotFoundError("Команда не найдена")

        items = await setlist_repo.list_items(self._db, setlist_id=setlist.id)
        public_items: list[PublicSetlistItemRead] = []
        for item in items:
            song = await song_repo.get_by_id(self._db, team_id=event.team_id, song_id=item.song_id)
            if song is None:
                continue
            public_items.append(
                PublicSetlistItemRead(
                    position=item.position,
                    song_title=song.title,
                    song_artist=song.artist,
                    key=item.key,
                    bpm=item.bpm,
                    transition=item.transition,
                    notes=item.notes,
                )
            )

        return PublicSetlistRead(
            team_name=team.name,
            event_title=event.title,
            service_datetime=event.service_datetime,
            location=event.location,
            setlist_notes=setlist.notes,
            items=public_items,
        )

    async def _read(self, setlist: Setlist) -> SetlistRead:
        """Сет-лист с упорядоченными позициями в виде схемы ответа."""
        items = await setlist_repo.list_items(self._db, setlist_id=setlist.id)
        return SetlistRead(
            id=setlist.id,
            event_id=setlist.event_id,
            notes=setlist.notes,
            is_published=setlist.is_published,
            public_token=setlist.public_token,
            updated_at=setlist.updated_at,
            items=[SetlistItemRead.model_validate(item) for item in items],
        )

    async def _require_event(self, *, team_id: uuid.UUID, event_id: uuid.UUID) -> None:
        event = await event_repo.get_by_id(self._db, team_id=team_id, event_id=event_id)
        if event is None:
            raise NotFoundError("Событие не найдено")

    async def _require_setlist(self, *, event_id: uuid.UUID) -> Setlist:
        setlist = await setlist_repo.get_by_event(self._db, event_id=event_id)
        if setlist is None:
            raise NotFoundError("Сет-лист не найден")
        return setlist

    async def _require_item(
        self,
        *,
        team_id: uuid.UUID,
        event_id: uuid.UUID,
        item_id: uuid.UUID,
    ) -> SetlistItem:
        await self._require_event(team_id=team_id, event_id=event_id)
        setlist = await self._require_setlist(event_id=event_id)
        item = await setlist_repo.get_item(self._db, setlist_id=setlist.id, item_id=item_id)
        if item is None:
            raise NotFoundError("Позиция сет-листа не найдена")
        return item
