"""Извлечение текста из PDF и Word. Определение типа файла — `app.core.import_files`."""

from app.services.song_import.extractors.docx import extract_docx_text
from app.services.song_import.extractors.pdf import extract_pdf_text

__all__ = [
    "extract_docx_text",
    "extract_pdf_text",
]
