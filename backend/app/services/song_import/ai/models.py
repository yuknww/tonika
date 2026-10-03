"""Модель AI-импорта песен (Polza.ai)."""

from __future__ import annotations

from app.core.config import get_settings

# Текстовый fallback остаётся экономичным; фото требуют внимательного чтения почерка.
# Каталог и цены: https://polza.ai/models
IMPORT_AI_MODEL = "openai/gpt-5.6-luna-pro"
IMPORT_VISION_MODEL = "openai/gpt-5.6-sol"


def resolve_import_model(*, vision: bool = False) -> str:
    """Возвращает модель фото или общую модель с совместимым fallback."""
    settings = get_settings()
    if vision and settings.ai_import_vision_model.strip():
        return settings.ai_import_vision_model.strip()
    override = settings.ai_import_model.strip()
    return override or (IMPORT_VISION_MODEL if vision else IMPORT_AI_MODEL)
