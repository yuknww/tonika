"""Тесты конфигурации приложения (`app.core.config`)."""

from __future__ import annotations

import pytest

from app.core.config import Settings, get_settings


def test_settings_default_values(monkeypatch: pytest.MonkeyPatch) -> None:
    """Дефолтные значения настроек соответствуют ожиданиям MVP."""
    # CI задаёт DEBUG=false для pytest — не смешиваем с проверкой дефолтов класса.
    monkeypatch.delenv("DEBUG", raising=False)

    settings = Settings()

    assert settings.app_name == "Tonika"
    assert settings.billing_enforced is False
    assert settings.api_prefix == "/api/v1"
    assert settings.environment == "dev"
    assert settings.debug is True


def test_settings_reads_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    """Переменные окружения переопределяют значения при создании `Settings()`."""
    monkeypatch.setenv("APP_NAME", "TestApp")
    monkeypatch.setenv("API_PREFIX", "/api/v2")
    monkeypatch.setenv("BILLING_ENFORCED", "true")

    settings = Settings()

    assert settings.app_name == "TestApp"
    assert settings.api_prefix == "/api/v2"
    assert settings.billing_enforced is True


def test_get_settings_returns_cached_singleton() -> None:
    """`get_settings()` кэширует результат и возвращает тот же объект."""
    get_settings.cache_clear()

    first = get_settings()
    second = get_settings()

    assert first is second

    get_settings.cache_clear()
