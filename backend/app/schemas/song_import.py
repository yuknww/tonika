"""Pydantic-схемы импорта песен."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, model_validator

from app.integrations.s3 import MAX_IMPORT_BYTES, PRESIGNED_UPLOAD_TTL_SECONDS
from app.services.song_import.extractors.detect import detect_file_kind

ImportConfidence = Literal["high", "medium", "low"]
ImportSource = Literal["url", "text", "file"]

IMPORT_ALLOWED_CONTENT_TYPES = frozenset(
    {
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "image/jpeg",
        "image/png",
        "image/webp",
    }
)


class SongImportUploadUrlCreate(BaseModel):
    """Запрос presigned URL для временного файла импорта."""

    original_name: str = Field(min_length=1, max_length=255)
    content_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=1, le=MAX_IMPORT_BYTES)

    @model_validator(mode="after")
    def validate_content_type(self) -> SongImportUploadUrlCreate:
        """Допускает поддерживаемые MIME; `application/octet-stream` — по расширению файла."""
        mime = self.content_type.split(";")[0].strip().lower()
        if mime in IMPORT_ALLOWED_CONTENT_TYPES:
            return self
        if mime == "application/octet-stream":
            try:
                detect_file_kind(original_name=self.original_name, content_type=mime)
            except ValueError as exc:
                raise ValueError(str(exc)) from exc
            return self
        msg = "Формат не поддерживается. Доступны: PDF, DOCX, JPEG, PNG, WebP"
        raise ValueError(msg)


class SongImportUploadUrlRead(BaseModel):
    """Presigned URL для загрузки файла импорта."""

    upload_url: str
    s3_key: str
    content_type: str
    expires_in: int = PRESIGNED_UPLOAD_TTL_SECONDS


class SongImportPreviewRequest(BaseModel):
    """Запрос предпросмотра импорта."""

    source: ImportSource
    url: HttpUrl | None = None
    raw_text: str | None = Field(default=None, max_length=100_000)
    s3_key: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_source_payload(self) -> SongImportPreviewRequest:
        """Проверяет, что для выбранного `source` передано соответствующее поле."""
        if self.source == "url" and self.url is None:
            msg = "Для импорта по ссылке укажите url"
            raise ValueError(msg)
        if self.source == "text" and not (self.raw_text and self.raw_text.strip()):
            msg = "Для импорта текста укажите raw_text"
            raise ValueError(msg)
        if self.source == "file" and not (self.s3_key and self.s3_key.strip()):
            msg = "Для импорта файла укажите s3_key"
            raise ValueError(msg)
        return self


class SongImportPreviewRead(BaseModel):
    """Предпросмотр импорта перед сохранением."""

    provider: str | None = None
    title: str
    artist: str | None = None
    original_key: str | None = Field(default=None, max_length=10)
    default_key: str | None = Field(default=None, max_length=10)
    bpm: int | None = Field(default=None, ge=20, le=400)
    meter: str | None = Field(default=None, max_length=10)
    chordpro_content: str
    source_url: str | None = None
    warnings: list[str] = Field(default_factory=list)
    confidence: ImportConfidence = "medium"


class SongImportConfirmRequest(BaseModel):
    """Подтверждение импорта с возможными правками пользователя."""

    provider: str | None = None
    title: str = Field(min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    original_key: str | None = Field(default=None, max_length=10)
    default_key: str | None = Field(default=None, max_length=10)
    bpm: int | None = Field(default=None, ge=20, le=400)
    meter: str | None = Field(default=None, max_length=10)
    chordpro_content: str = Field(min_length=1)
    source_url: str | None = Field(default=None, max_length=1000)
    tags: list[str] = Field(default_factory=list)
    language: str | None = Field(default=None, max_length=20)
