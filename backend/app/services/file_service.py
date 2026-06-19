"""Сервис файлов: регистрация метаданных загруженных в S3 объектов."""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError
from app.models.file import File
from app.repositories import file_repo, team_repo
from app.schemas.file import FileRegister

logger = logging.getLogger(__name__)


class FileService:
    """Бизнес-логика метаданных файлов."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def register(
        self,
        *,
        team_id: uuid.UUID,
        creator_id: uuid.UUID,
        payload: FileRegister,
    ) -> File:
        """Регистрирует метаданные файла и учитывает объём в TeamUsage.

        Raises:
            ConflictError: файл с таким s3_key уже зарегистрирован.
        """
        existing = await file_repo.get_by_s3_key(self._db, s3_key=payload.s3_key)
        if existing is not None:
            raise ConflictError("Файл с таким ключом уже зарегистрирован")

        file = await file_repo.create_file(
            self._db,
            team_id=team_id,
            s3_key=payload.s3_key,
            original_name=payload.original_name,
            content_type=payload.content_type,
            size_bytes=payload.size_bytes,
            created_by=creator_id,
        )

        usage = await team_repo.get_usage(self._db, team_id=team_id)
        if usage is not None:
            usage.storage_bytes += payload.size_bytes

        await self._db.commit()
        await self._db.refresh(file)
        logger.info(
            "Файл зарегистрирован",
            extra={"team_id": str(team_id), "file_id": str(file.id)},
        )
        return file
