"""Сервис файлов: presigned URL, регистрация метаданных загруженных в S3 объектов.

Наружу отдаёт только Pydantic-схемы `app.schemas.file`.
"""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.constants import PLAN_LIMITS
from app.core.errors import ConflictError, NotFoundError, PermissionDeniedError
from app.integrations import s3 as s3_client
from app.repositories import file_repo, membership_repo, team_repo
from app.schemas.file import (
    FileDownloadRead,
    FileRead,
    FileRegister,
    FileUploadUrlCreate,
    FileUploadUrlRead,
)
from app.services import billing_service

logger = logging.getLogger(__name__)


class FileService:
    """Бизнес-логика метаданных файлов."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def create_upload_url(
        self,
        *,
        team_id: uuid.UUID,
        payload: FileUploadUrlCreate,
    ) -> FileUploadUrlRead:
        """Выдаёт presigned URL для загрузки файла в S3.

        Raises:
            PermissionDeniedError: тариф Free или превышен лимит хранилища.
        """
        await self._require_storage_available(team_id=team_id, increment=payload.size_bytes)

        s3_key = s3_client.build_s3_key(
            team_id=team_id,
            original_name=payload.original_name,
        )
        upload_url = s3_client.generate_presigned_upload_url(
            s3_key=s3_key,
            content_type=payload.content_type,
        )
        return FileUploadUrlRead(
            upload_url=upload_url,
            s3_key=s3_key,
            expires_in=s3_client.PRESIGNED_UPLOAD_TTL_SECONDS,
        )

    async def register(
        self,
        *,
        team_id: uuid.UUID,
        creator_id: uuid.UUID,
        payload: FileRegister,
    ) -> FileRead:
        """Регистрирует метаданные файла и учитывает объём в TeamUsage.

        Raises:
            ConflictError: файл с таким s3_key уже зарегистрирован.
            PermissionDeniedError: тариф Free или превышен лимит хранилища.
        """
        await self._require_storage_available(team_id=team_id, increment=payload.size_bytes)

        if not payload.s3_key.startswith(f"teams/{team_id}/"):
            raise PermissionDeniedError("Недопустимый ключ файла для этой команды")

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
        return FileRead.model_validate(file)

    async def get_download_url(
        self,
        *,
        file_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> FileDownloadRead:
        """Возвращает presigned URL для скачивания файла участнику команды.

        Raises:
            NotFoundError: файл не найден.
            PermissionDeniedError: пользователь не состоит в команде файла.
        """
        file = await file_repo.get_by_id_global(self._db, file_id=file_id)
        if file is None:
            raise NotFoundError("Файл не найден")

        membership = await membership_repo.get_by_user_team(
            self._db,
            user_id=user_id,
            team_id=file.team_id,
        )
        if membership is None or not membership.is_active:
            raise PermissionDeniedError("Нет доступа к этому файлу")

        # Участник сверх лимита тарифа заблокирован — не выдаём ссылку в обход team-роутов.
        within = await billing_service.is_membership_within_limit(
            self._db, team_id=file.team_id, membership=membership
        )
        if not within:
            raise PermissionDeniedError("Доступ к команде ограничен тарифом")

        # Файлы скрыты на тарифах без хранилища (Free): доступны только ссылки на разборы.
        plan = await billing_service.get_team_plan(self._db, team_id=file.team_id)
        max_storage = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"]).get("max_storage_bytes", 0)
        if get_settings().billing_enforced and max_storage == 0:
            raise PermissionDeniedError("Файлы доступны на тарифе Team и выше")

        return FileDownloadRead(
            download_url=s3_client.generate_presigned_download_url(s3_key=file.s3_key),
            original_name=file.original_name,
            content_type=file.content_type,
            expires_in=s3_client.PRESIGNED_DOWNLOAD_TTL_SECONDS,
        )

    async def _require_storage_available(
        self,
        *,
        team_id: uuid.UUID,
        increment: int,
    ) -> None:
        """Тариф должен включать хранилище, а прирост — укладываться в лимит."""
        plan = await billing_service.get_team_plan(self._db, team_id=team_id)
        limits = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"])
        max_storage = limits.get("max_storage_bytes", 0)
        if max_storage == 0:
            raise PermissionDeniedError("Загрузка файлов доступна на тарифе Team и выше")

        await billing_service.check_limit(
            self._db,
            team_id=team_id,
            resource="max_storage_bytes",
            increment=increment,
        )
