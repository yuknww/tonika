"""Точка входа FastAPI: фабрика приложения, middleware и обработчики ошибок."""

from __future__ import annotations

import logging
import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.router import api_router
from app.core.config import get_settings
from app.core.errors import DomainError, error_payload
from app.core.logging import setup_logging
from app.db.redis import create_redis_client
from app.realtime.subscriber import start_realtime_subscriber, stop_realtime_subscriber

logger = logging.getLogger(__name__)


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Старт/стоп фоновых задач приложения."""
    settings = get_settings()
    redis = create_redis_client()
    if settings.realtime_enabled:
        await start_realtime_subscriber(redis)
    try:
        yield
    finally:
        await stop_realtime_subscriber()
        await redis.aclose()


def create_app() -> FastAPI:
    """Создаёт и конфигурирует экземпляр приложения."""
    settings = get_settings()
    setup_logging(debug=settings.debug)

    app = FastAPI(title=settings.app_name, debug=settings.debug, lifespan=_lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    _register_middleware(app)
    _register_exception_handlers(app)

    app.include_router(api_router, prefix=settings.api_prefix)
    return app


def _register_middleware(app: FastAPI) -> None:
    """Подключает middleware логирования запросов с корреляцией по request_id."""

    @app.middleware("http")
    async def log_requests(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request_id = str(uuid.uuid4())
        request.state.request_id = request_id
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            duration_ms = (time.perf_counter() - start) * 1000
            logger.exception(
                "Необработанная ошибка запроса",
                extra={
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "duration_ms": round(duration_ms, 1),
                },
            )
            raise
        duration_ms = (time.perf_counter() - start) * 1000
        logger.info(
            "Запрос обработан",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "duration_ms": round(duration_ms, 1),
            },
        )
        response.headers["X-Request-ID"] = request_id
        return response


def _register_exception_handlers(app: FastAPI) -> None:
    """Маппит доменные исключения в единый формат ошибки API."""

    @app.exception_handler(DomainError)
    async def handle_domain_error(request: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_payload(exc.code, exc.message, exc.details),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_payload("http_error", str(exc.detail)),
        )


app = create_app()
