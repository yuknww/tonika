"""Pydantic-схемы метаданных файлов в S3."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.integrations.s3 import MAX_UPLOAD_BYTES


class FileRegister(BaseModel):
    """Регистрация метаданных загруженного в S3 файла."""

    s3_key: str = Field(min_length=1, max_length=500)
    original_name: str = Field(min_length=1, max_length=255)
    content_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=0, le=MAX_UPLOAD_BYTES)


class FileUploadUrlCreate(BaseModel):
    """Запрос presigned URL для загрузки файла в S3."""

    original_name: str = Field(min_length=1, max_length=255)
    content_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=1, le=MAX_UPLOAD_BYTES)


class FileUploadUrlRead(BaseModel):
    """Presigned URL и ключ для последующей регистрации файла."""

    upload_url: str
    s3_key: str
    expires_in: int


class FileRead(BaseModel):
    """Метаданные файла."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    team_id: UUID
    s3_key: str
    original_name: str
    content_type: str
    size_bytes: int
    created_at: datetime


class FileDownloadRead(BaseModel):
    """Presigned URL для скачивания или открытия файла."""

    download_url: str
    original_name: str
    content_type: str
    expires_in: int
