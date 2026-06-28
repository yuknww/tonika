"""Извлечение текста из PDF."""

from __future__ import annotations

import fitz


def extract_pdf_text(data: bytes) -> str:
    """Возвращает plain text из PDF (постранично)."""
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        parts: list[str] = []
        for page in doc:
            text = page.get_text().strip()
            if text:
                parts.append(text)
        return "\n\n".join(parts)
    finally:
        doc.close()
