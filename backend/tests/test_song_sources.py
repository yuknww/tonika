"""Тесты PATCH/DELETE источников песни."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from app.core.telegram import TelegramUser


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


async def login(client: AsyncClient, init_data: str) -> str:
    resp = await client.post("/api/v1/auth/telegram", json={"init_data": init_data})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_update_and_delete_song_source(client: AsyncClient) -> None:
    token = await login(client, "source-edit-user")
    headers = {"Authorization": f"Bearer {token}"}

    team_resp = await client.post("/api/v1/teams", json={"name": "Sources Team"}, headers=headers)
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    song_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs",
        json={"title": "Test Song"},
        headers=headers,
    )
    assert song_resp.status_code == 201
    song_id = song_resp.json()["id"]

    create_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/sources",
        json={"type": "other", "url": "https://holychords.pro/1", "title": "Old title"},
        headers=headers,
    )
    assert create_resp.status_code == 201
    source_id = create_resp.json()["id"]

    patch_resp = await client.patch(
        f"/api/v1/teams/{team_id}/songs/{song_id}/sources/{source_id}",
        json={"title": "New title", "url": "https://kg-music.club/songs/test"},
        headers=headers,
    )
    assert patch_resp.status_code == 200, patch_resp.text
    assert patch_resp.json()["title"] == "New title"

    delete_resp = await client.delete(
        f"/api/v1/teams/{team_id}/songs/{song_id}/sources/{source_id}",
        headers=headers,
    )
    assert delete_resp.status_code == 204

    detail_resp = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}",
        headers=headers,
    )
    assert detail_resp.status_code == 200
    assert detail_resp.json()["sources"] == []
