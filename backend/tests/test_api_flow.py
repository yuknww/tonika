"""Интеграционные тесты API: полные флоу с реальной (тестовой) БД и фейковым Redis."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from app.core.telegram import TelegramUser

# ---------------------------------------------------------------------------
# Вспомогательные функции и фикстуры
# ---------------------------------------------------------------------------


def _make_fake_verify(telegram_id: str) -> TelegramUser:
    """Возвращает TelegramUser, где telegram_id — переданная строка."""
    return TelegramUser(
        telegram_id=telegram_id,
        display_name=f"User {telegram_id}",
        username=None,
        avatar_url=None,
    )


@pytest.fixture(autouse=True)
def patch_verify_init_data(monkeypatch: pytest.MonkeyPatch) -> None:
    """Заменяет verify_init_data в auth_service: init_data используется как telegram_id."""
    monkeypatch.setattr(
        "app.services.auth_service.verify_init_data",
        lambda init_data, *, bot_token, max_age_seconds=86400: _make_fake_verify(init_data),
    )


async def login(client: AsyncClient, init_data: str) -> str:
    """Логинится и возвращает access_token."""
    resp = await client.post("/api/v1/auth/telegram", json={"init_data": init_data})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def auth_headers(token: str) -> dict[str, str]:
    """Формирует заголовок Authorization: Bearer."""
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# Тест 1: вход через Telegram
# ---------------------------------------------------------------------------


async def test_telegram_login_creates_user(client: AsyncClient) -> None:
    """POST /auth/telegram создаёт пользователя; повторный вход — тот же user.id."""
    resp1 = await client.post("/api/v1/auth/telegram", json={"init_data": "tg_user_1"})
    assert resp1.status_code == 200
    body1 = resp1.json()
    assert "access_token" in body1
    assert "refresh_token" in body1
    assert body1["user"]["display_name"] == "User tg_user_1"
    user_id_first = body1["user"]["id"]

    # Повторный вход с тем же init_data
    resp2 = await client.post("/api/v1/auth/telegram", json={"init_data": "tg_user_1"})
    assert resp2.status_code == 200
    assert resp2.json()["user"]["id"] == user_id_first


async def test_dev_login_default_user(client: AsyncClient) -> None:
    """POST /auth/dev-login без тела входит под демо-пользователем (telegram_id=1001)."""
    resp = await client.post("/api/v1/auth/dev-login", json={})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "access_token" in body
    assert body["user"]["display_name"] == "Тимофей"

    # Повторный dev-вход по тому же telegram_id — тот же пользователь.
    again = await client.post("/api/v1/auth/dev-login", json={"telegram_id": "1001"})
    assert again.status_code == 200
    assert again.json()["user"]["id"] == body["user"]["id"]


# ---------------------------------------------------------------------------
# Тест 2: создание команды
# ---------------------------------------------------------------------------


async def test_create_team_full(client: AsyncClient) -> None:
    """POST /teams создаёт команду; GET /teams возвращает её с access_level=owner."""
    token = await login(client, "owner_team_test")
    headers = auth_headers(token)

    # Создаём команду
    resp = await client.post(
        "/api/v1/teams",
        json={"name": "Моя команда", "city": "Москва"},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    team = resp.json()
    assert team["name"] == "Моя команда"
    assert team["city"] == "Москва"
    team_id = team["id"]

    # Список команд
    list_resp = await client.get("/api/v1/teams", headers=headers)
    assert list_resp.status_code == 200
    teams = list_resp.json()
    assert len(teams) == 1
    assert teams[0]["id"] == team_id
    assert teams[0]["access_level"] == "owner"


async def test_usage_endpoint(client: AsyncClient) -> None:
    """GET /teams/{id}/usage возвращает member_count и plan."""
    token = await login(client, "owner_usage_test")
    headers = auth_headers(token)

    team_resp = await client.post(
        "/api/v1/teams",
        json={"name": "Команда usage", "city": None},
        headers=headers,
    )
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    usage_resp = await client.get(f"/api/v1/teams/{team_id}/usage", headers=headers)
    assert usage_resp.status_code == 200, usage_resp.text
    usage = usage_resp.json()
    assert usage["member_count"] == 1
    assert usage["plan"] == "free"
    assert usage["plan_status"] == "active"
    assert usage["plan_valid_until"] is None


# ---------------------------------------------------------------------------
# Тест 3: флоу приглашения
# ---------------------------------------------------------------------------


async def test_invite_accept_flow(client: AsyncClient) -> None:
    """Owner создаёт invite; второй пользователь принимает; повторный accept -> 409."""
    owner_token = await login(client, "owner_invite_flow")
    owner_headers = auth_headers(owner_token)

    # Создаём команду
    team_resp = await client.post(
        "/api/v1/teams",
        json={"name": "Invite команда", "city": None},
        headers=owner_headers,
    )
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    # Создаём приглашение
    invite_resp = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    assert invite_resp.status_code == 201, invite_resp.text
    invite_token = invite_resp.json()["token"]

    # Публичное превью без авторизации
    preview_resp = await client.get(f"/api/v1/invites/{invite_token}")
    assert preview_resp.status_code == 200
    assert preview_resp.json()["team"]["name"] == "Invite команда"

    # Второй пользователь принимает приглашение
    member_token = await login(client, "member_invite_flow")
    member_headers = auth_headers(member_token)

    accept_resp = await client.post(
        f"/api/v1/invites/{invite_token}/accept",
        headers=member_headers,
    )
    assert accept_resp.status_code == 200, accept_resp.text
    membership = accept_resp.json()
    assert membership["access_level"] == "member"
    assert membership["team_id"] == team_id

    # Повторный accept тем же пользователем -> 409
    repeat_resp = await client.post(
        f"/api/v1/invites/{invite_token}/accept",
        headers=member_headers,
    )
    assert repeat_resp.status_code == 409, repeat_resp.text


# ---------------------------------------------------------------------------
# Тест 4: участник не может создать приглашение
# ---------------------------------------------------------------------------


async def test_member_cannot_create_invite(client: AsyncClient) -> None:
    """Участник с access_level=member получает 403 при попытке создать приглашение."""
    owner_token = await login(client, "owner_perm_test")
    owner_headers = auth_headers(owner_token)

    # Owner создаёт команду
    team_resp = await client.post(
        "/api/v1/teams",
        json={"name": "Команда прав", "city": None},
        headers=owner_headers,
    )
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    # Owner создаёт multi-use invite для member
    invite_resp = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    assert invite_resp.status_code == 201
    invite_token = invite_resp.json()["token"]

    # Member вступает
    member_token = await login(client, "member_perm_test")
    member_headers = auth_headers(member_token)
    accept_resp = await client.post(
        f"/api/v1/invites/{invite_token}/accept",
        headers=member_headers,
    )
    assert accept_resp.status_code == 200

    # Member пытается создать приглашение -> 403
    bad_resp = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member"},
        headers=member_headers,
    )
    assert bad_resp.status_code == 403, bad_resp.text


# ---------------------------------------------------------------------------
# Тест 5: /me возвращает членства
# ---------------------------------------------------------------------------


async def test_me_lists_memberships(client: AsyncClient) -> None:
    """После создания команды GET /me содержит членство с access_level=owner."""
    token = await login(client, "owner_me_test")
    headers = auth_headers(token)

    # Создаём команду
    team_resp = await client.post(
        "/api/v1/teams",
        json={"name": "Команда для me", "city": None},
        headers=headers,
    )
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    # Проверяем /me
    me_resp = await client.get("/api/v1/me", headers=headers)
    assert me_resp.status_code == 200
    me = me_resp.json()
    memberships = me["memberships"]
    assert any(m["team_id"] == team_id and m["access_level"] == "owner" for m in memberships)


# ---------------------------------------------------------------------------
# Тест 6: неавторизованный запрос
# ---------------------------------------------------------------------------


async def test_unauthorized_without_token(client: AsyncClient) -> None:
    """GET /teams без заголовка Authorization возвращает 401."""
    resp = await client.get("/api/v1/teams")
    assert resp.status_code == 401, resp.text
