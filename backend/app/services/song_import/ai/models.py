"""Профили моделей AI-импорта."""

from __future__ import annotations

from typing import Literal

ImportAiModelTier = Literal["standard", "fast"]

# standard — точнее на фото; fast — быстрее на сложных PDF/Word fallback.
IMPORT_AI_MODELS: dict[ImportAiModelTier, str] = {
    "standard": "gpt-5.4",
    "fast": "claude-sonnet-4.6",
}

DEFAULT_IMPORT_AI_MODEL: ImportAiModelTier = "standard"


def resolve_import_model(tier: ImportAiModelTier | None) -> str:
    """Возвращает slug модели по профилю."""
    key = tier or DEFAULT_IMPORT_AI_MODEL
    return IMPORT_AI_MODELS[key]
