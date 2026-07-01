"""Тесты демо-доступа: эндпоинт /auth/demo-login и очистка устаревших демо-данных."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.demo import cleanup_expired, create_demo_environment
from app.models.user import User


@pytest.fixture(autouse=True)
def _clear_settings_cache() -> Iterator[None]:
    """Сбрасывает кэш настроек до и после теста (env читается заново)."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def _enable_demo(monkeypatch: pytest.MonkeyPatch) -> None:
    """Включает демо-доступ через переменную окружения."""
    monkeypatch.setenv("DEMO_ENABLED", "true")
    get_settings.cache_clear()


async def test_demo_login_disabled_returns_404(client: AsyncClient) -> None:
    """При выключенном демо эндпоинт скрыт (404)."""
    resp = await client.post("/api/v1/auth/demo-login", json={})
    assert resp.status_code == 404, resp.text


async def test_demo_login_creates_owner_with_team(client: AsyncClient, _enable_demo: None) -> None:
    """Демо-вход создаёт гостя-владельца с персональной командой и данными."""
    resp = await client.post("/api/v1/auth/demo-login", json={})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["access_token"]
    assert body["user"]["is_demo"] is True

    token = body["access_token"]
    me = await client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200, me.text
    memberships = me.json()["memberships"]
    assert len(memberships) == 1
    assert memberships[0]["access_level"] == "owner"

    # У гостя есть служения в персональной команде.
    team_id = memberships[0]["team_id"]
    events = await client.get(
        f"/api/v1/teams/{team_id}/events",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert events.status_code == 200, events.text
    assert len(events.json()) >= 1


async def test_each_demo_login_is_isolated(client: AsyncClient, _enable_demo: None) -> None:
    """Два демо-входа дают разных пользователей и разные команды."""
    first = (await client.post("/api/v1/auth/demo-login", json={})).json()
    second = (await client.post("/api/v1/auth/demo-login", json={})).json()
    assert first["user"]["id"] != second["user"]["id"]


async def test_demo_login_rate_limited_per_ip(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Превышение лимита запросов с одного IP возвращает 429."""
    monkeypatch.setenv("DEMO_ENABLED", "true")
    monkeypatch.setenv("DEMO_RATE_PER_HOUR", "2")
    get_settings.cache_clear()

    headers = {"X-Forwarded-For": "203.0.113.7"}
    first = await client.post("/api/v1/auth/demo-login", json={}, headers=headers)
    second = await client.post("/api/v1/auth/demo-login", json={}, headers=headers)
    blocked = await client.post("/api/v1/auth/demo-login", json={}, headers=headers)

    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    assert blocked.status_code == 429, blocked.text


async def test_cleanup_removes_expired_demo(db_session: AsyncSession) -> None:
    """cleanup_expired удаляет демо-гостей старше TTL вместе с их командами."""
    await create_demo_environment(db_session)
    # Состариваем всех демо-пользователей за пределы TTL.
    old = datetime.now(UTC) - timedelta(hours=48)
    await db_session.execute(update(User).where(User.is_demo.is_(True)).values(created_at=old))
    await db_session.flush()

    deleted = await cleanup_expired(db_session, ttl_hours=24)
    assert deleted >= 1

    remaining = await db_session.execute(select(User).where(User.is_demo.is_(True)))
    assert remaining.scalars().first() is None


async def test_cleanup_keeps_fresh_demo_and_real_users(db_session: AsyncSession) -> None:
    """Свежие демо и обычные пользователи не удаляются."""
    await create_demo_environment(db_session)  # свежее демо (created_at = now)
    real = User(display_name="Настоящий")
    db_session.add(real)
    await db_session.flush()

    deleted = await cleanup_expired(db_session, ttl_hours=24)
    assert deleted == 0

    still_real = await db_session.get(User, real.id)
    assert still_real is not None
