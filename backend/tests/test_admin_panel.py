"""Тесты admin-панели: доступ платформенного админа, выдача тарифа, автодаунгрейд."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.telegram import TelegramUser
from app.repositories import user_repo
from app.services import billing_service
from tests.test_stage1_flow import auth_headers, create_team, login

ADMIN_TELEGRAM_ID = "admin-42"


def _make_fake_verify(telegram_id: str) -> TelegramUser:
    return TelegramUser(
        telegram_id=telegram_id,
        display_name=f"User {telegram_id}",
        username=None,
        avatar_url=None,
    )


@pytest.fixture(autouse=True)
def patch_verify_init_data(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.services.auth_service.verify_init_data",
        lambda init_data, *, bot_token, max_age_seconds=86400: _make_fake_verify(init_data),
    )


@pytest.fixture(autouse=True)
def _admin_allowlist(monkeypatch: pytest.MonkeyPatch):
    """Все тесты файла идут с одним платформенным админом (ADMIN_TELEGRAM_ID)."""
    monkeypatch.setenv("PLATFORM_ADMIN_TELEGRAM_IDS", ADMIN_TELEGRAM_ID)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_non_admin_gets_403(client: AsyncClient) -> None:
    """Обычный пользователь не входит в список платформенных админов — 403."""
    headers = auth_headers(await login(client, "owner_not_admin"))
    resp = await client.get("/api/v1/admin/accounts", headers=headers)
    assert resp.status_code == 403, resp.text


@pytest.mark.asyncio
async def test_non_admin_gets_403_on_grant_plan(client: AsyncClient) -> None:
    """PATCH выдачи тарифа тоже защищён — обычный пользователь получает 403."""
    headers = auth_headers(await login(client, "owner_not_admin_patch"))
    resp = await client.patch(
        f"/api/v1/admin/accounts/{uuid.uuid4()}/plan",
        json={"plan": "pro", "days": 30},
        headers=headers,
    )
    assert resp.status_code == 403, resp.text


@pytest.mark.asyncio
async def test_non_admin_gets_403_on_get_account(client: AsyncClient) -> None:
    """Детали конкретного аккаунта тоже защищены — обычный пользователь получает 403."""
    headers = auth_headers(await login(client, "owner_not_admin_detail"))
    resp = await client.get(f"/api/v1/admin/accounts/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 403, resp.text


@pytest.mark.asyncio
async def test_non_admin_gets_403_on_stats_and_users(client: AsyncClient) -> None:
    """Сводка и список пользователей защищены — обычный пользователь получает 403."""
    headers = auth_headers(await login(client, "owner_not_admin_stats"))
    stats_resp = await client.get("/api/v1/admin/stats", headers=headers)
    users_resp = await client.get("/api/v1/admin/users", headers=headers)
    assert stats_resp.status_code == 403, stats_resp.text
    assert users_resp.status_code == 403, users_resp.text


@pytest.mark.asyncio
async def test_admin_platform_stats_and_users(client: AsyncClient) -> None:
    """Админ видит сводку платформы и список реальных пользователей."""
    owner_headers = auth_headers(await login(client, "owner_stats_target"))
    await create_team(client, owner_headers, "Команда для сводки")

    admin_headers = auth_headers(await login(client, ADMIN_TELEGRAM_ID))

    stats_resp = await client.get("/api/v1/admin/stats", headers=admin_headers)
    assert stats_resp.status_code == 200, stats_resp.text
    stats = stats_resp.json()
    assert stats["users_total"] >= 2
    assert stats["teams_total"] >= 1
    assert stats["songs_total"] >= 0
    assert stats["events_total"] >= 0

    users_resp = await client.get("/api/v1/admin/users", headers=admin_headers)
    assert users_resp.status_code == 200, users_resp.text
    users = users_resp.json()
    assert users["total"] >= 2
    assert any("owner_stats_target" in item["display_name"] for item in users["items"])
    assert all(item["membership_count"] >= 0 for item in users["items"])

    found_resp = await client.get(
        "/api/v1/admin/users",
        params={"search": "stats_target"},
        headers=admin_headers,
    )
    assert found_resp.status_code == 200, found_resp.text
    found = found_resp.json()["items"]
    assert len(found) == 1
    assert "stats_target" in found[0]["display_name"]

    empty_resp = await client.get(
        "/api/v1/admin/users",
        params={"search": "no-such-user-xyz"},
        headers=admin_headers,
    )
    assert empty_resp.status_code == 200, empty_resp.text
    assert empty_resp.json()["items"] == []


@pytest.mark.asyncio
async def test_admin_users_excludes_demo_guests(client: AsyncClient) -> None:
    """Демо-гости не попадают в сводку и список пользователей."""
    demo_resp = await client.post("/api/v1/auth/demo-login", json={})
    assert demo_resp.status_code == 200, demo_resp.text
    demo_user_id = demo_resp.json()["user"]["id"]

    admin_headers = auth_headers(await login(client, ADMIN_TELEGRAM_ID))
    users_resp = await client.get("/api/v1/admin/users", headers=admin_headers)
    assert users_resp.status_code == 200, users_resp.text
    user_ids = [item["user_id"] for item in users_resp.json()["items"]]
    assert demo_user_id not in user_ids


@pytest.mark.asyncio
async def test_me_reports_platform_admin_flag(client: AsyncClient) -> None:
    """`/me` отдаёт is_platform_admin=true только для админского Telegram ID."""
    admin_headers = auth_headers(await login(client, ADMIN_TELEGRAM_ID))
    admin_me = await client.get("/api/v1/me", headers=admin_headers)
    assert admin_me.status_code == 200, admin_me.text
    assert admin_me.json()["is_platform_admin"] is True

    other_headers = auth_headers(await login(client, "owner_regular"))
    other_me = await client.get("/api/v1/me", headers=other_headers)
    assert other_me.status_code == 200, other_me.text
    assert other_me.json()["is_platform_admin"] is False


@pytest.mark.asyncio
async def test_admin_lists_accounts_and_grants_plan(client: AsyncClient) -> None:
    """Админ видит список аккаунтов, находит владельца по поиску и выдаёт тариф."""
    owner_headers = auth_headers(await login(client, "owner_grant_target"))
    await create_team(client, owner_headers, "Команда для выдачи")

    admin_headers = auth_headers(await login(client, ADMIN_TELEGRAM_ID))

    # Владелец найден по подстроке имени (display_name = "User owner_grant_target").
    found_resp = await client.get(
        "/api/v1/admin/accounts",
        params={"search": "grant_target"},
        headers=admin_headers,
    )
    assert found_resp.status_code == 200, found_resp.text
    found = found_resp.json()["items"]
    assert len(found) == 1
    assert "Команда для выдачи" in found[0]["team_names"]

    # Запрос, которому точно не должно быть соответствий, отдаёт пустой список.
    empty_resp = await client.get(
        "/api/v1/admin/accounts",
        params={"search": "no-such-owner-xyz"},
        headers=admin_headers,
    )
    assert empty_resp.status_code == 200, empty_resp.text
    assert empty_resp.json()["items"] == []

    all_resp = await client.get("/api/v1/admin/accounts", headers=admin_headers)
    assert all_resp.status_code == 200, all_resp.text
    accounts = all_resp.json()["items"]
    # Находим аккаунт-владельца команды по названию команды в team_names.
    target = next(a for a in accounts if "Команда для выдачи" in a["team_names"])
    assert target["plan"] == "free"
    owner_user_id = target["owner_user_id"]

    grant_resp = await client.patch(
        f"/api/v1/admin/accounts/{owner_user_id}/plan",
        json={"plan": "pro", "days": 60},
        headers=admin_headers,
    )
    assert grant_resp.status_code == 200, grant_resp.text
    granted = grant_resp.json()
    assert granted["plan"] == "pro"
    assert granted["valid_until"] is not None
    assert any(t["name"] == "Команда для выдачи" for t in granted["teams"])

    detail_resp = await client.get(f"/api/v1/admin/accounts/{owner_user_id}", headers=admin_headers)
    assert detail_resp.status_code == 200, detail_resp.text
    assert detail_resp.json()["plan"] == "pro"


@pytest.mark.asyncio
async def test_grant_plan_without_days_is_unlimited(client: AsyncClient) -> None:
    """Без `days` план выдаётся без ограничения по сроку (valid_until=None)."""
    owner_headers = auth_headers(await login(client, "owner_unlimited"))
    await create_team(client, owner_headers, "Безлимитная команда")
    admin_headers = auth_headers(await login(client, ADMIN_TELEGRAM_ID))

    accounts = (await client.get("/api/v1/admin/accounts", headers=admin_headers)).json()["items"]
    target = next(a for a in accounts if "Безлимитная команда" in a["team_names"])

    resp = await client.patch(
        f"/api/v1/admin/accounts/{target['owner_user_id']}/plan",
        json={"plan": "team"},
        headers=admin_headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["valid_until"] is None
    assert resp.json()["plan"] == "team"


@pytest.mark.asyncio
async def test_grant_plan_rejects_unknown_plan(client: AsyncClient) -> None:
    """Неизвестное значение тарифа отдаёт 422."""
    owner_headers = auth_headers(await login(client, "owner_bad_plan"))
    await create_team(client, owner_headers, "Команда для ошибки")
    admin_headers = auth_headers(await login(client, ADMIN_TELEGRAM_ID))

    accounts = (await client.get("/api/v1/admin/accounts", headers=admin_headers)).json()["items"]
    target = next(a for a in accounts if "Команда для ошибки" in a["team_names"])

    resp = await client.patch(
        f"/api/v1/admin/accounts/{target['owner_user_id']}/plan",
        json={"plan": "ultra", "days": 10},
        headers=admin_headers,
    )
    assert resp.status_code == 422, resp.text


async def _create_owner(db: AsyncSession, *, name: str) -> uuid.UUID:
    """Создаёт пользователя-владельца (без команды) для тестов подписки."""
    user = await user_repo.create_user_with_identity(
        db,
        display_name=name,
        avatar_url=None,
        provider="telegram",
        identifier=f"{name}-{uuid.uuid4()}",
    )
    return user.id


@pytest.mark.asyncio
async def test_get_owner_subscription_hides_expired_plan(db_session: AsyncSession) -> None:
    """Защитная проверка: истёкший план отдаётся как free, даже без прогона воркера."""
    owner_id = await _create_owner(db_session, name="Истёкший")
    await user_repo.upsert_subscription(
        db_session,
        owner_user_id=owner_id,
        plan="pro",
        valid_until=datetime.now(UTC) - timedelta(days=1),
    )
    await db_session.commit()

    info = await billing_service.get_owner_subscription(db_session, owner_user_id=owner_id)
    assert info.plan == "free"


@pytest.mark.asyncio
async def test_downgrade_expired_subscriptions_resets_plan(db_session: AsyncSession) -> None:
    """Воркер переводит истёкшие платные подписки на free и снимает срок."""
    owner_id = await _create_owner(db_session, name="Истёкшая команда")
    await user_repo.upsert_subscription(
        db_session,
        owner_user_id=owner_id,
        plan="team",
        valid_until=datetime.now(UTC) - timedelta(hours=1),
    )
    await db_session.commit()

    count = await billing_service.downgrade_expired_subscriptions(db_session)
    assert count == 1

    subscription = await user_repo.get_subscription_by_owner(db_session, owner_user_id=owner_id)
    assert subscription is not None
    assert subscription.plan == "free"
    assert subscription.valid_until is None


@pytest.mark.asyncio
async def test_downgrade_ignores_active_and_unlimited_plans(db_session: AsyncSession) -> None:
    """Не трогает планы без срока и планы, у которых срок ещё не истёк."""
    unlimited_owner = await _create_owner(db_session, name="Безлимитный")
    active_owner = await _create_owner(db_session, name="Активный")
    await user_repo.upsert_subscription(
        db_session, owner_user_id=unlimited_owner, plan="pro", valid_until=None
    )
    await user_repo.upsert_subscription(
        db_session,
        owner_user_id=active_owner,
        plan="team",
        valid_until=datetime.now(UTC) + timedelta(days=30),
    )
    await db_session.commit()

    count = await billing_service.downgrade_expired_subscriptions(db_session)
    assert count == 0
