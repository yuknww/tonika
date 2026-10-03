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
    telegram_bot_username: str = ""
    # Публичный URL PWA (кнопки «Открыть» в боте; web_app требует HTTPS).
    public_app_url: str = "https://app.tonika.space"

    # Уведомления (очередь + планировщик; см. docs/architecture/notifications.md)
    notify_queue_key: str = "notify:tasks"
    # In-app real-time (SSE + Redis pub/sub)
    realtime_enabled: bool = True
    realtime_bus_channel: str = "realtime:bus"
    # Как часто планировщик проверяет «пора напомнить» (секунды).
    scheduler_interval_seconds: int = 300
    # За сколько часов до служения напоминать не ответившим.
    reminder_unconfirmed_hours: int = 48
    # За сколько часов до служения напоминать «посмотреть разборы».
    reminder_review_hours: int = 72

    # S3-совместимое хранилище
    s3_endpoint_url: str = "http://localhost:9000"
    # Публичный endpoint для presigned URL (браузер).
    # Docker: S3_ENDPOINT_URL=minio:9000, S3_PUBLIC_ENDPOINT_URL=localhost:9000.
    s3_public_endpoint_url: str = ""
    s3_access_key: str = "minioadmin"
    s3_secret_key: str = "minioadmin"
    s3_bucket: str = "tonika"
    # Регион для подписи SigV4. boto3 требует его всегда, даже когда хранилище
    # его игнорирует: без региона и без ~/.aws/config клиент падает с NoRegionError.
    # MinIO (dev) — us-east-1; Selectel — имя пула (ru-1); Beget — ru1.
    s3_region: str = "us-east-1"
    # Стиль адресации: path (endpoint/бакет/ключ) или virtual (бакет.endpoint/ключ).
    # boto3 с кастомным endpoint по умолчанию использует path. Selectel требует
    # virtual — без него CORS на бакете не работает, и presigned-загрузка из
    # браузера падает на preflight (см. docs/deployment.md).
    s3_addressing_style: str = "path"

    # Тарифы: в MVP enforcement выключен (см. docs/product/monetization.md)
    billing_enforced: bool = False

    # Платформенный админ (см. docs/architecture/admin.md): Telegram ID через запятую,
    # кому доступна межкомандная admin-панель (/admin/*). Пусто — панель недоступна никому.
    platform_admin_telegram_ids: str = ""

    # Демо-доступ (см. docs/deployment.md): включает эндпоинт /auth/demo-login на любом
    # окружении. Каждый вход создаёт одноразового гостя с персональной демо-командой,
    # которую планировщик воркера удаляет спустя demo_ttl_hours.
    demo_enabled: bool = False
    demo_ttl_hours: int = 24
    # Анти-абуз демо-входа: лимит запросов с одного IP в час и потолок живых демо-гостей.
    demo_rate_per_hour: int = 5
    demo_max_active: int = 300

    # CORS
    cors_origins: list[str] = ["http://localhost:5173"]

    # AI-импорт песен (фаза 2: PDF/Word/фото) — см. docs/architecture/song-import.md
    ai_import_enabled: bool = False
    ai_import_base_url: str = "https://polza.ai/api"
    ai_import_api_key: str = ""
    # Необязательное переопределение модели, см. ai/models.py и https://polza.ai/models.
    ai_import_model: str = ""
    # Фото может требовать более сильной vision-модели; пусто → общая модель импорта.
    ai_import_vision_model: str = ""


@lru_cache
def get_settings() -> Settings:
    """Возвращает singleton настроек (кэшируется на время процесса)."""
    return Settings()
