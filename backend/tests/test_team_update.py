"""Тесты PATCH /teams/{id} — переименование команды."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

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


async def _invite_member(
    client: AsyncClient,
    owner_headers: dict[str, str],
    team_id: str,
    init_data: str,
) -> dict[str, str]:
    invite_resp = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    assert invite_resp.status_code == 201, invite_resp.text
    token = invite_resp.json()["token"]
    member_headers = auth_headers(await login(client, init_data))
    accept = await client.post(f"/api/v1/invites/{token}/accept", headers=member_headers)
    assert accept.status_code == 200, accept.text
    return member_headers


@pytest.mark.asyncio
async def test_owner_renames_team(client: AsyncClient) -> None:
    """Owner может переименовать команду; имя нормализуется."""
    headers = auth_headers(await login(client, "owner_team_rename"))
    team_id = await create_team(client, headers, "Старое имя")

    resp = await client.patch(
        f"/api/v1/teams/{team_id}",
        json={"name": "  Новое имя  "},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["name"] == "Новое имя"

    get_resp = await client.get(f"/api/v1/teams/{team_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["name"] == "Новое имя"

    list_resp = await client.get("/api/v1/teams", headers=headers)
    assert list_resp.status_code == 200
    teams = list_resp.json()
    assert any(t["id"] == team_id and t["name"] == "Новое имя" for t in teams)


@pytest.mark.asyncio
async def test_member_cannot_rename_team(client: AsyncClient) -> None:
    """Обычный участник не может менять название (team.update — только owner)."""
    owner_headers = auth_headers(await login(client, "owner_team_rename_deny"))
    team_id = await create_team(client, owner_headers, "Команда")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_team_rename_deny")

    resp = await client.patch(
        f"/api/v1/teams/{team_id}",
        json={"name": "Взлом"},
        headers=member_headers,
    )
    assert resp.status_code == 403, resp.text


@pytest.mark.asyncio
async def test_rename_rejects_empty_name(client: AsyncClient) -> None:
    """Пустое название после нормализации — 422."""
    headers = auth_headers(await login(client, "owner_team_rename_empty"))
    team_id = await create_team(client, headers, "Команда")

    resp = await client.patch(
        f"/api/v1/teams/{team_id}",
        json={"name": "   "},
        headers=headers,
    )
    assert resp.status_code == 422, resp.text
