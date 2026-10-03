"""Клиент OpenAI-compatible API Polza.ai для AI-импорта."""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
from dataclasses import dataclass
from typing import Any, Literal

import httpx
from pydantic import BaseModel, Field
from pydantic import ValidationError as PydanticValidationError

from app.core.config import get_settings
from app.services.song_import.ai.models import resolve_import_model
from app.services.song_import.ai.photo_views import PhotoView, prepare_photo_views
from app.services.song_import.ai.prompts import (
    SYSTEM_PROMPT,
    TEXT_USER_TEMPLATE,
    VISION_SYSTEM_PROMPT,
    VISION_USER_TEMPLATE,
)

logger = logging.getLogger(__name__)

_JSON_BLOCK = re.compile(r"\{[\s\S]*\}")

# Ошибки Polza приходят как {"error": {"code": ..., "message": ...}}.
_PROVIDER_ERRORS: dict[int, str] = {
    401: "AI-сервис отклонил ключ доступа",
    402: "На балансе AI-сервиса закончились средства",
    429: "AI-сервис перегружен, попробуйте через минуту",
    503: "AI-сервис временно недоступен, попробуйте позже",
}


class AiImportPayload(BaseModel):
    """Ответ LLM после парсинга JSON."""

    title: str = Field(min_length=1)
    artist: str | None = None
    original_key: str | None = None
    chordpro_content: str = Field(min_length=1)
    warnings: list[str] = Field(default_factory=list)
    confidence: Literal["medium", "low"] = "medium"


@dataclass
class AiImportClient:
    """HTTP-клиент к Polza.ai (OpenAI-compatible chat completions)."""

    async def parse_text(
        self,
        *,
        raw_text: str,
        title_hint: str | None = None,
    ) -> AiImportPayload:
        """Конвертирует plain text в ChordPro через LLM."""
        user_content = TEXT_USER_TEMPLATE.format(
            title_hint=title_hint or "неизвестно",
            raw_text=raw_text[:80_000],
        )
        return await self._complete(user_content=user_content)

    async def parse_image(
        self,
        *,
        image_bytes: bytes,
        content_type: str,
        title_hint: str | None = None,
    ) -> AiImportPayload:
        """Распознаёт chord sheet на фото через vision."""
        views = await asyncio.to_thread(prepare_photo_views, image_bytes, content_type=content_type)
        user_text = VISION_USER_TEMPLATE.format(title_hint=title_hint or "неизвестно")
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": VISION_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": user_text},
                    *_photo_content(views),
                ],
            },
        ]
        return await self._complete_messages(messages, vision=True)

    async def _complete(self, *, user_content: str) -> AiImportPayload:
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
        ]
        return await self._complete_messages(messages)

    async def _complete_messages(
        self,
        messages: list[dict[str, Any]],
        *,
        vision: bool = False,
    ) -> AiImportPayload:
        settings = get_settings()
        if not settings.ai_import_enabled:
            msg = "AI-импорт отключён на сервере"
            raise ValueError(msg)
        if not settings.ai_import_api_key:
            msg = "AI-импорт не настроен (ключ API)"
            raise ValueError(msg)

        url = f"{settings.ai_import_base_url.rstrip('/')}/v1/chat/completions"
        payload = {
            "model": resolve_import_model(vision=vision),
            "messages": messages,
            "response_format": {"type": "json_object"},
            # Для рукописных аккордов нужно сопоставлять надписи и слоги;
            # текстовые документы сохраняют прежний минимальный бюджет.
            # Формат Polza — вложенный объект, см. docs/osobennosti/reasoning-tokens.
            "reasoning": {"effort": "medium" if vision else "low", "exclude": True},
        }
        headers = {
            "Authorization": f"Bearer {settings.ai_import_api_key}",
            "Content-Type": "application/json",
        }

        try:
            async with httpx.AsyncClient(timeout=180.0) as client:
                response = await client.post(url, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            logger.warning("AI import: сеть недоступна", exc_info=exc)
            msg = "Не удалось обратиться к AI-сервису"
            raise ValueError(msg) from exc

        if response.status_code >= 400:
            logger.warning(
                "AI import: ошибка провайдера",
                extra={
                    "status": response.status_code,
                    "detail": _provider_error_detail(response),
                },
            )
            raise ValueError(
                _PROVIDER_ERRORS.get(response.status_code, "Не удалось обратиться к AI-сервису")
            )

        try:
            data = response.json()
        except ValueError as exc:
            msg = "Некорректный ответ AI-сервиса"
            raise ValueError(msg) from exc

        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            msg = "Некорректный ответ AI-сервиса"
            raise ValueError(msg) from exc

        return _parse_ai_json(str(content))


def _photo_content(views: list[PhotoView]) -> list[dict[str, Any]]:
    # OpenAI-compatible API принимает неоднородный JSON с текстом и изображениями.
    content: list[dict[str, Any]] = []
    for view in views:
        encoded = base64.b64encode(view.image_bytes).decode("ascii")
        content.extend(
            [
                {"type": "text", "text": view.label},
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:image/jpeg;base64,{encoded}", "detail": "high"},
                },
            ]
        )
    return content


def _provider_error_detail(response: httpx.Response) -> str:
    """Достаёт code/message из тела ошибки Polza для логов."""
    try:
        error = response.json().get("error") or {}
    except ValueError:
        return response.text[:200]
    return f"{error.get('code')}: {error.get('message')}"


def _parse_ai_json(raw: str) -> AiImportPayload:
    """Извлекает и валидирует JSON из ответа модели."""
    text = raw.strip()
    try:
        return AiImportPayload.model_validate(json.loads(text))
    except json.JSONDecodeError:
        match = _JSON_BLOCK.search(text)
        if match is None:
            msg = "AI не вернул JSON"
            raise ValueError(msg) from None
        try:
            return AiImportPayload.model_validate(json.loads(match.group(0)))
        except (json.JSONDecodeError, PydanticValidationError) as exc:
            msg = "AI вернул некорректный JSON"
            raise ValueError(msg) from exc
    except PydanticValidationError as exc:
        msg = "AI вернул неполные данные"
        raise ValueError(msg) from exc
