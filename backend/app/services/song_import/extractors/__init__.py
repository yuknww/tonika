"""Извлечение текста из PDF, Word и определение типа файла."""

from app.services.song_import.extractors.detect import ImportFileKind, detect_file_kind
from app.services.song_import.extractors.docx import extract_docx_text
from app.services.song_import.extractors.pdf import extract_pdf_text

__all__ = [
    "ImportFileKind",
    "detect_file_kind",
    "extract_docx_text",
    "extract_pdf_text",
]
