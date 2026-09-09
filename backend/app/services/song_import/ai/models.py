"""Модель AI-импорта песен (Polza.ai)."""

from __future__ import annotations

from app.core.config import get_settings

# Единственная модель импорта: vision + structured output, дешёвая на фото.
# Каталог и цены: https://polza.ai/models
IMPORT_AI_MODEL = "openai/gpt-5.6-luna-pro"


def resolve_import_model() -> str:
    """Возвращает slug модели: переопределение из env или дефолт."""
    override = get_settings().ai_import_model.strip()
    return override or IMPORT_AI_MODEL
