"""Извлечение текста из Word (.docx)."""

from __future__ import annotations

from io import BytesIO

from docx import Document


def extract_docx_text(data: bytes) -> str:
    """Возвращает текст параграфов из DOCX."""
    document = Document(BytesIO(data))
    lines = [paragraph.text.strip() for paragraph in document.paragraphs if paragraph.text.strip()]
    return "\n".join(lines)
