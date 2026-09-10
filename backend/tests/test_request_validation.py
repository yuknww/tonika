"""Валидация входных данных на границе API: чужой `team_id` и неизвестный `access_level`.

Оба поля приходят из тела запроса, поэтому проверяются явно: без этого неизвестная
команда падала бы нарушением FK (500), чужая — молча записывала бы настройки, а
неизвестный `access_level` бросал бы `ValueError` внутри хэндлера (тоже 500).
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient

from app.core.telegram import TelegramUser

pytestmark = pytest.mark.asyncio


@pytest.fixture(autouse=True)
def patch_verify_init_data(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.services.auth_service.verify_init_data",
        lambda init_data, *, bot_token, max_age_seconds=86400: TelegramUser(
            telegram_id=init_data,
            display_name=f"User {init_data}",
            username=None,
            avatar_url=None,
        ),
    )


async def _login(client: AsyncClient, tg: str) -> dict[str, str]:
    resp = await client.post("/api/v1/auth/telegram", json={"init_data": tg})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


async def _team(client: AsyncClient, headers: dict[str, str]) -> str:
    resp = await client.post("/api/v1/teams", json={"name": "Проверка"}, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


async def test_unknown_team_in_preferences_is_404(client: AsyncClient) -> None:
    headers = await _login(client, "zz_pref_1")
    resp = await client.put(
        "/api/v1/me/notification-preferences",
        json={
            "items": [
                {
                    "team_id": str(uuid.uuid4()),
                    "kind": "day_before",
                    "via_email": False,
                    "via_telegram": True,
                }
            ]
        },
        headers=headers,
    )
    assert resp.status_code == 404, resp.text


async def test_foreign_team_in_preferences_is_404(client: AsyncClient) -> None:
    owner = await _login(client, "zz_owner_2")
    team_id = await _team(client, owner)
    outsider = await _login(client, "zz_outsider_2")
    resp = await client.put(
        "/api/v1/me/notification-preferences",
        json={
            "items": [
                {
                    "team_id": team_id,
                    "kind": "day_before",
                    "via_email": False,
                    "via_telegram": True,
                }
            ]
        },
        headers=outsider,
    )
    assert resp.status_code == 404, resp.text


async def test_own_team_in_preferences_still_works(client: AsyncClient) -> None:
    owner = await _login(client, "zz_owner_4")
    team_id = await _team(client, owner)
    resp = await client.put(
        "/api/v1/me/notification-preferences",
        json={
            "items": [
                {
                    "team_id": team_id,
                    "kind": "day_before",
                    "via_email": False,
                    "via_telegram": True,
                }
            ]
        },
        headers=owner,
    )
    assert resp.status_code == 200, resp.text


async def test_bad_access_level_is_422(client: AsyncClient) -> None:
    owner = await _login(client, "zz_owner_3")
    team_id = await _team(client, owner)
    invite = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner,
    )
    member = await _login(client, "zz_member_3")
    accept = await client.post(f"/api/v1/invites/{invite.json()['token']}/accept", headers=member)
    membership_id = accept.json()["id"]
    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{membership_id}/access",
        json={"access_level": "superadmin"},
        headers=owner,
    )
    assert resp.status_code == 422, resp.text

    ok = await client.patch(
        f"/api/v1/teams/{team_id}/members/{membership_id}/access",
        json={"access_level": "leader"},
        headers=owner,
    )
    assert ok.status_code == 200, ok.text


async def test_telegram_config_public(client: AsyncClient) -> None:
    resp = await client.get("/api/v1/auth/telegram-config")
    assert resp.status_code == 200, resp.text
