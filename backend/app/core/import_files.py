"""Типы файлов импорта песен: определение по MIME/расширению и обратная подстановка MIME.

Живёт в `core`, потому что нужно и схемам (валидация запроса), и сервисам импорта —
слой схем не должен зависеть от сервисов.
"""

from __future__ import annotations

from typing import Literal

ImportFileKind = Literal["pdf", "docx", "photo"]

# MIME → тип файла; это же множество — допустимые content_type при запросе upload-url.
_MIME_MAP: dict[str, ImportFileKind] = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "image/jpeg": "photo",
    "image/png": "photo",
    "image/webp": "photo",
}
IMPORT_ALLOWED_CONTENT_TYPES = frozenset(_MIME_MAP)

_EXT_MAP: dict[str, ImportFileKind] = {
    ".pdf": "pdf",
    ".docx": "docx",
    ".jpg": "photo",
    ".jpeg": "photo",
    ".png": "photo",
    ".webp": "photo",
}

# Расширение → MIME для случаев, когда клиент прислал `application/octet-stream`.
_EXT_TO_MIME = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".png": "image/png",
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def detect_file_kind(*, original_name: str, content_type: str) -> ImportFileKind:
    """Возвращает тип файла по MIME или расширению.

    Raises:
        ValueError: формат не поддерживается.
    """
    mime = content_type.split(";")[0].strip().lower()
    if mime in _MIME_MAP:
        return _MIME_MAP[mime]

    lower = original_name.lower()
    for ext, kind in _EXT_MAP.items():
        if lower.endswith(ext):
            return kind

    msg = "Формат не поддерживается. Доступны: PDF, DOCX, JPEG, PNG, WebP"
    raise ValueError(msg)


def guess_content_type(original_name: str) -> str:
    """MIME по расширению файла; неизвестное расширение — `application/octet-stream`."""
    lower = original_name.lower()
    for ext, mime in _EXT_TO_MIME.items():
        if lower.endswith(ext):
            return mime
    return "application/octet-stream"
