"""Интеграционные тесты приложения FastAPI (`app.main`)."""

from __future__ import annotations

import httpx
import pytest

from app.core.errors import NotFoundError
from app.main import create_app


@pytest.mark.asyncio
async def test_domain_error_handler_returns_unified_format() -> None:
    """Доменное `NotFoundError` маппится в единый формат ошибки API."""
    app = create_app()

    async def raise_not_found() -> None:
        raise NotFoundError("нет")

    app.add_api_route("/test-not-found", raise_not_found, methods=["GET"])

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/test-not-found")

    assert response.status_code == 404
    assert response.json() == {
        "error": {"code": "not_found", "message": "нет", "details": None}
    }


@pytest.mark.asyncio
async def test_request_id_header_is_added() -> None:
    """Middleware добавляет непустой заголовок `X-Request-ID`."""
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/v1/health")

    request_id = response.headers.get("X-Request-ID")
    assert request_id
    assert len(request_id) > 0


@pytest.mark.asyncio
async def test_unknown_path_returns_http_error_format() -> None:
    """Несуществующий путь возвращает формат `http_error` со статусом 404."""
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/v1/unknown-path")

    assert response.status_code == 404
    body = response.json()
    assert body == {
        "error": {"code": "http_error", "message": "Not Found", "details": None}
    }
