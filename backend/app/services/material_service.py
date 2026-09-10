"""Сервис материалов песни: разборы по функции, прогресс и «мои разборы».

Наружу отдаёт только Pydantic-схемы `app.schemas.material`; «материал + прогресс» —
это `MaterialWithProgressRead`, им же пользуется экран подготовки.
"""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, ValidationError
from app.models.enums import MaterialProgressStatus
from app.models.material import SongMaterial
from app.repositories import file_repo, material_repo, membership_repo, song_repo, team_repo
from app.schemas.material import (
    MaterialCreate,
    MaterialRead,
    MaterialUpdate,
    MaterialWithProgressRead,
    ProgressRead,
    ProgressUpdate,
)

logger = logging.getLogger(__name__)


class MaterialService:
    """Бизнес-логика материалов и прогресса."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def create_material(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        creator_id: uuid.UUID,
        payload: MaterialCreate,
    ) -> MaterialRead:
        """Создаёт материал/разбор по песне.

        Raises:
            NotFoundError: песня, функция или файл не найдены в команде.
        """
        await self._require_song(team_id=team_id, song_id=song_id)

        if payload.team_role_id is not None:
            role = await team_repo.get_role(self._db, team_id=team_id, role_id=payload.team_role_id)
            if role is None:
                raise NotFoundError("Функция команды не найдена")

        if payload.file_id is not None:
            file = await file_repo.get_by_id(self._db, team_id=team_id, file_id=payload.file_id)
            if file is None:
                raise NotFoundError("Файл не найден в команде")

        material = await material_repo.create_material(
            self._db,
            song_id=song_id,
            kind=payload.kind,
            title=payload.title,
            team_role_id=payload.team_role_id,
            url=payload.url,
            file_id=payload.file_id,
            note=payload.note,
            created_by=creator_id,
        )
        await self._db.commit()
        await self._db.refresh(material)
        return MaterialRead.model_validate(material)

    async def update_material(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        material_id: uuid.UUID,
        payload: MaterialUpdate,
    ) -> MaterialRead:
        """Обновляет метаданные материала (без смены файла).

        Raises:
            NotFoundError: песня, функция или материал не найдены.
        """
        material = await self._require_material(
            team_id=team_id, song_id=song_id, material_id=material_id
        )

        if payload.team_role_id is not None:
            role = await team_repo.get_role(self._db, team_id=team_id, role_id=payload.team_role_id)
            if role is None:
                raise NotFoundError("Функция команды не найдена")

        data = payload.model_dump(exclude_unset=True)
        for field, value in data.items():
            setattr(material, field, value)

        await self._db.commit()
        await self._db.refresh(material)
        return MaterialRead.model_validate(material)

    async def list_materials(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
    ) -> list[MaterialRead]:
        """Возвращает все материалы песни.

        Raises:
            NotFoundError: песня не найдена.
        """
        await self._require_song(team_id=team_id, song_id=song_id)
        materials = await material_repo.list_for_song(self._db, song_id=song_id)
        return [MaterialRead.model_validate(m) for m in materials]

    async def my_materials(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> list[MaterialWithProgressRead]:
        """Возвращает материалы песни, видимые пользователю, с его прогрессом.

        Видны общие материалы (`team_role_id IS NULL`) и материалы под функции
        пользователя в этой команде.

        Raises:
            NotFoundError: песня не найдена.
        """
        membership = await membership_repo.get_by_user_team(
            self._db, user_id=user_id, team_id=team_id
        )
        role_ids: set[uuid.UUID] = set()
        if membership is not None:
            role_ids = set(
                await membership_repo.list_role_ids(self._db, membership_id=membership.id)
            )
        return await self.my_materials_for_roles(
            team_id=team_id,
            song_id=song_id,
            user_id=user_id,
            role_ids=role_ids,
        )

    async def my_materials_for_roles(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        user_id: uuid.UUID,
        role_ids: set[uuid.UUID],
    ) -> list[MaterialWithProgressRead]:
        """Материалы песни, видимые по заданным функциям (например, роли на событии).

        Raises:
            NotFoundError: песня не найдена.
        """
        await self._require_song(team_id=team_id, song_id=song_id)

        all_materials = await material_repo.list_for_song(self._db, song_id=song_id)
        visible = [m for m in all_materials if m.team_role_id is None or m.team_role_id in role_ids]

        progress_rows = await material_repo.list_progress_for_user(
            self._db, user_id=user_id, material_ids=[m.id for m in visible]
        )
        progress_by_material = {p.material_id: p.status for p in progress_rows}

        items: list[MaterialWithProgressRead] = []
        for m in visible:
            item = MaterialWithProgressRead.model_validate(m)
            item.progress = progress_by_material.get(m.id, MaterialProgressStatus.NOT_OPENED)
            items.append(item)
        return items

    async def delete_material(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        material_id: uuid.UUID,
    ) -> None:
        """Удаляет материал песни.

        Raises:
            NotFoundError: песня или материал не найдены.
        """
        material = await self._require_material(
            team_id=team_id, song_id=song_id, material_id=material_id
        )
        await material_repo.delete_material(self._db, material=material)
        await self._db.commit()

    async def set_progress(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        material_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: ProgressUpdate,
    ) -> ProgressRead:
        """Создаёт/обновляет статус прогресса пользователя по материалу.

        Raises:
            NotFoundError: песня или материал не найдены.
            ValidationError: недопустимый статус.
        """
        if payload.status not in set(MaterialProgressStatus):
            raise ValidationError("Недопустимый статус прогресса")

        material = await self._require_material(
            team_id=team_id, song_id=song_id, material_id=material_id
        )

        progress = await material_repo.get_progress(
            self._db, material_id=material.id, user_id=user_id
        )
        if progress is None:
            progress = await material_repo.create_progress(
                self._db,
                material_id=material.id,
                user_id=user_id,
                status=payload.status,
            )
        else:
            progress.status = payload.status

        await self._db.commit()
        await self._db.refresh(progress)
        return ProgressRead.model_validate(progress)

    async def _require_song(self, *, team_id: uuid.UUID, song_id: uuid.UUID) -> None:
        song = await song_repo.get_by_id(self._db, team_id=team_id, song_id=song_id)
        if song is None:
            raise NotFoundError("Песня не найдена")

    async def _require_material(
        self,
        *,
        team_id: uuid.UUID,
        song_id: uuid.UUID,
        material_id: uuid.UUID,
    ) -> SongMaterial:
        await self._require_song(team_id=team_id, song_id=song_id)
        material = await material_repo.get_by_id(self._db, material_id=material_id)
        if material is None or material.song_id != song_id:
            raise NotFoundError("Материал не найден")
        return material
