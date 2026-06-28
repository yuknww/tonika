"""Тесты CRUD функций команды (team_role)."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from app.core.config import get_settings
from app.core.telegram import TelegramUser
from tests.test_stage1_flow import auth_headers, create_team, login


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
def _clear_settings_cache() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


async def _roles(client: AsyncClient, team_id: str, headers: dict[str, str]) -> list[dict]:
    resp = await client.get(f"/api/v1/teams/{team_id}/roles", headers=headers)
    assert resp.status_code == 200, resp.text
    data: list[dict] = resp.json()
    return data


@pytest.mark.asyncio
async def test_create_custom_role(client: AsyncClient) -> None:
    """Leader создаёт кастомную функцию."""
    headers = auth_headers(await login(client, "owner_roles_crud_1"))
    team_id = await create_team(client, headers, "CRUD роли")

    resp = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "  Саксофон  "},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["name"] == "Саксофон"
    assert data["is_default"] is False

    roles = await _roles(client, team_id, headers)
    assert any(r["name"] == "Саксофон" for r in roles)


@pytest.mark.asyncio
async def test_create_role_duplicate_name(client: AsyncClient) -> None:
    """Дубликат активного имени — 409."""
    headers = auth_headers(await login(client, "owner_roles_crud_2"))
    team_id = await create_team(client, headers, "CRUD дубликат")

    first = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "DJ"},
        headers=headers,
    )
    assert first.status_code == 201, first.text

    second = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "DJ"},
        headers=headers,
    )
    assert second.status_code == 409, second.text


@pytest.mark.asyncio
async def test_create_role_after_archive_same_name(client: AsyncClient) -> None:
    """После архива можно создать функцию с тем же именем."""
    headers = auth_headers(await login(client, "owner_roles_crud_3"))
    team_id = await create_team(client, headers, "CRUD повтор")

    created = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "Свет"},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    role_id = created.json()["id"]

    deleted = await client.delete(
        f"/api/v1/teams/{team_id}/roles/{role_id}",
        headers=headers,
    )
    assert deleted.status_code == 204, deleted.text

    again = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "Свет"},
        headers=headers,
    )
    assert again.status_code == 201, again.text


@pytest.mark.asyncio
async def test_member_cannot_create_role(client: AsyncClient) -> None:
    """Участник без leader+ не может создавать функции."""
    owner_headers = auth_headers(await login(client, "owner_roles_crud_4"))
    team_id = await create_team(client, owner_headers, "CRUD права")

    member_token = await login(client, "member_roles_crud_4")
    member_headers = auth_headers(member_token)
    invite_resp = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    assert invite_resp.status_code == 201, invite_resp.text
    token = invite_resp.json()["token"]

    accept = await client.post(f"/api/v1/invites/{token}/accept", headers=member_headers)
    assert accept.status_code == 200, accept.text

    resp = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "Запрет"},
        headers=member_headers,
    )
    assert resp.status_code == 403, resp.text


@pytest.mark.asyncio
async def test_rename_custom_role(client: AsyncClient) -> None:
    """Кастомную функцию можно переименовать."""
    headers = auth_headers(await login(client, "owner_roles_crud_5"))
    team_id = await create_team(client, headers, "CRUD rename")

    created = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "Старое"},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    role_id = created.json()["id"]

    patched = await client.patch(
        f"/api/v1/teams/{team_id}/roles/{role_id}",
        json={"name": "Новое"},
        headers=headers,
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["name"] == "Новое"


@pytest.mark.asyncio
async def test_rename_default_role_forbidden(client: AsyncClient) -> None:
    """Стандартную функцию переименовать нельзя."""
    headers = auth_headers(await login(client, "owner_roles_crud_6"))
    team_id = await create_team(client, headers, "CRUD default")

    roles = await _roles(client, team_id, headers)
    default = next(r for r in roles if r["is_default"])

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/roles/{default['id']}",
        json={"name": "Другое имя"},
        headers=headers,
    )
    assert resp.status_code == 422, resp.text


@pytest.mark.asyncio
async def test_archive_role(client: AsyncClient) -> None:
    """Архивированная функция исчезает из списка; повтор — 404."""
    headers = auth_headers(await login(client, "owner_roles_crud_7"))
    team_id = await create_team(client, headers, "CRUD archive")

    roles_before = await _roles(client, team_id, headers)
    target = roles_before[0]

    deleted = await client.delete(
        f"/api/v1/teams/{team_id}/roles/{target['id']}",
        headers=headers,
    )
    assert deleted.status_code == 204, deleted.text

    roles_after = await _roles(client, team_id, headers)
    assert all(r["id"] != target["id"] for r in roles_after)

    again = await client.delete(
        f"/api/v1/teams/{team_id}/roles/{target['id']}",
        headers=headers,
    )
    assert again.status_code == 404, again.text


@pytest.mark.asyncio
async def test_list_roles_sorted_by_name(client: AsyncClient) -> None:
    """GET /roles возвращает функции, отсортированные по алфавиту имени."""
    headers = auth_headers(await login(client, "owner_roles_crud_8"))
    team_id = await create_team(client, headers, "CRUD sort")

    roles = await _roles(client, team_id, headers)
    names = [r["name"] for r in roles]
    assert names == sorted(names)


@pytest.mark.asyncio
async def test_create_role_blocked_on_free_when_billing_enforced(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """При billing_enforced=true на Free POST /roles — 403."""
    monkeypatch.setenv("BILLING_ENFORCED", "true")
    get_settings.cache_clear()

    headers = auth_headers(await login(client, "owner_roles_crud_9"))
    team_id = await create_team(client, headers, "CRUD billing")

    resp = await client.post(
        f"/api/v1/teams/{team_id}/roles",
        json={"name": "Платная"},
        headers=headers,
    )
    assert resp.status_code == 403, resp.text
    assert "тариф" in resp.json()["error"]["message"].lower()
