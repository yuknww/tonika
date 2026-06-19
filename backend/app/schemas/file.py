"""Pydantic-схемы метаданных файлов в S3."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class FileRegister(BaseModel):
    """Регистрация метаданных загруженного в S3 файла.

    В MVP загрузка базовая: клиент кладёт объект в S3 по `s3_key`, затем
    регистрирует его метаданные здесь. Реальная выдача presigned-URL — позже.
    """

    s3_key: str = Field(min_length=1, max_length=500)
    original_name: str = Field(min_length=1, max_length=255)
    content_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=0)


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
