"""HTTP-fetch для импорта песен (whitelist доменов)."""

from __future__ import annotations

import logging

import httpx

from app.core.errors import ValidationError

logger = logging.getLogger(__name__)

ALLOWED_HOSTS = frozenset(
    {
        "holychords.pro",
        "www.holychords.pro",
        "fonki.pro",
        "www.fonki.pro",
        "kg-music.club",
        "www.kg-music.club",
    }
)

USER_AGENT = "TonikaSongImport/1.0 (+https://app.tonika.space)"
MAX_BODY_BYTES = 512_000
TIMEOUT_SECONDS = 10.0


async def fetch_url(url: str) -> str:
    """Загружает HTML страницы с whitelist-домена.

    Raises:
        ValidationError: домен не в whitelist или ответ слишком большой.
    """
    parsed = httpx.URL(url)
    host = parsed.host or ""
    if host not in ALLOWED_HOSTS:
        msg = f"Домен не поддерживается для импорта: {host}"
        raise ValidationError(msg)

    async with httpx.AsyncClient(
        timeout=TIMEOUT_SECONDS,
        follow_redirects=True,
        headers={"User-Agent": USER_AGENT},
    ) as client:
        try:
            response = await client.get(url)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            logger.warning("Ошибка загрузки URL импорта", extra={"url": url}, exc_info=True)
            msg = f"Не удалось загрузить страницу: {exc}"
            raise ValidationError(msg) from exc

    content = response.content
    if len(content) > MAX_BODY_BYTES:
        msg = "Страница слишком большая для импорта"
        raise ValidationError(msg)

    return response.text
