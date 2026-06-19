"""Конфигурация приложения через переменные окружения."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Настройки приложения. Значения берутся из окружения или `.env`."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Общее
    app_name: str = "Tonika"
    environment: Literal["dev", "staging", "prod"] = "dev"
    debug: bool = True
    api_prefix: str = "/api/v1"

    # База данных
    database_url: str = Field(
        default="postgresql+asyncpg://tonika:tonika@localhost:5432/tonika",
        description="DSN PostgreSQL (async, asyncpg)",
    )

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Аутентификация (JWT)
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    access_token_ttl_minutes: int = 30
    refresh_token_ttl_days: int = 30

    # Telegram
    telegram_bot_token: str = ""

    # S3-совместимое хранилище
    s3_endpoint_url: str = "http://localhost:9000"
    s3_access_key: str = "minioadmin"
    s3_secret_key: str = "minioadmin"
    s3_bucket: str = "tonika"

    # Тарифы: в MVP enforcement выключен (см. docs/product/monetization.md)
    billing_enforced: bool = False

    # CORS
    cors_origins: list[str] = ["http://localhost:5173"]


@lru_cache
def get_settings() -> Settings:
    """Возвращает singleton настроек (кэшируется на время процесса)."""
    return Settings()
