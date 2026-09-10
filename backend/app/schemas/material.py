"""Pydantic-схемы материалов песни и прогресса участника."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import MaterialProgressStatus


class MaterialCreate(BaseModel):
    """Создание материала/разбора. Нужно указать либо `url`, либо `file_id`."""

    kind: str
    title: str = Field(min_length=1, max_length=200)
    team_role_id: UUID | None = None
    url: str | None = Field(default=None, max_length=1000)
    file_id: UUID | None = None
    note: str | None = None

    @model_validator(mode="after")
    def _require_url_or_file(self) -> "MaterialCreate":
        """Для всех типов кроме заметки нужна ссылка или файл."""
        if self.kind != "note" and self.url is None and self.file_id is None:
            raise ValueError("Нужно указать url или file_id")
        return self


class MaterialUpdate(BaseModel):
    """Частичное обновление материала (без смены файла)."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    team_role_id: UUID | None = None
    url: str | None = Field(default=None, max_length=1000)
    note: str | None = None


class MaterialRead(BaseModel):
    """Материал/разбор по песне."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    song_id: UUID
    team_role_id: UUID | None = None
    kind: str
    url: str | None = None
    file_id: UUID | None = None
    title: str
    note: str | None = None
    created_at: datetime


class MaterialWithProgressRead(MaterialRead):
    """Материал вместе с личным прогрессом текущего пользователя («Мои разборы»).

    Дефолт позволяет собрать модель прямо из ORM-объекта одним `model_validate`
    и проставить фактический прогресс присваиванием — у самого материала такого
    атрибута нет, он приходит отдельной выборкой.
    """

    progress: str = MaterialProgressStatus.NOT_OPENED


class ProgressUpdate(BaseModel):
    """Обновление статуса прогресса по материалу."""

    status: str


class ProgressRead(BaseModel):
    """Прогресс участника по материалу."""

    model_config = ConfigDict(from_attributes=True)

    material_id: UUID
    status: str
    updated_at: datetime
