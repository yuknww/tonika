"""Определение типа файла импорта."""

from __future__ import annotations

from typing import Literal

ImportFileKind = Literal["pdf", "docx", "photo"]

_MIME_MAP: dict[str, ImportFileKind] = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "image/jpeg": "photo",
    "image/png": "photo",
    "image/webp": "photo",
}

_EXT_MAP: dict[str, ImportFileKind] = {
    ".pdf": "pdf",
    ".docx": "docx",
    ".jpg": "photo",
    ".jpeg": "photo",
    ".png": "photo",
    ".webp": "photo",
}


def detect_file_kind(*, original_name: str, content_type: str) -> ImportFileKind:
    """Возвращает тип файла по MIME или расширению."""
    mime = content_type.split(";")[0].strip().lower()
    if mime in _MIME_MAP:
        return _MIME_MAP[mime]

    lower = original_name.lower()
    for ext, kind in _EXT_MAP.items():
        if lower.endswith(ext):
            return kind

    msg = "Формат не поддерживается. Доступны: PDF, DOCX, JPEG, PNG, WebP"
    raise ValueError(msg)
