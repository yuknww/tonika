"""Pydantic-схемы импорта песен."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, model_validator

ImportConfidence = Literal["high", "medium", "low"]
ImportSource = Literal["url", "text"]


class SongImportPreviewRequest(BaseModel):
    """Запрос предпросмотра импорта."""

    source: ImportSource
    url: HttpUrl | None = None
    raw_text: str | None = Field(default=None, max_length=100_000)

    @model_validator(mode="after")
    def validate_source_payload(self) -> SongImportPreviewRequest:
        if self.source == "url" and self.url is None:
            msg = "Для импорта по ссылке укажите url"
            raise ValueError(msg)
        if self.source == "text" and not (self.raw_text and self.raw_text.strip()):
            msg = "Для импорта текста укажите raw_text"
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
