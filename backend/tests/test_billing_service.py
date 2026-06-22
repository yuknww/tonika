"""Тесты billing-ready сервиса и копирования песен между командами."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import LimitReachedError, PermissionDeniedError
from app.core.telegram import TelegramUser
from app.services import billing_service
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


@pytest.mark.asyncio
async def test_feature_enabled_when_billing_off(db_session: AsyncSession) -> None:
    """При выключенном enforcement любая фича доступна."""
    enabled = await billing_service.feature_enabled(
        db_session,
        team_id=uuid.uuid4(),
        feature="song_transfer",
    )
    assert enabled is True


@pytest.mark.asyncio
async def test_song_copy_between_teams(client: AsyncClient) -> None:
    """Leader копирует песню с версией и источником в другую свою команду."""
    headers = auth_headers(await login(client, "owner_copy_s4"))
    team_a = await create_team(client, headers, "Команда A")
    team_b = await create_team(client, headers, "Команда B")

    song_resp = await client.post(
        f"/api/v1/teams/{team_a}/songs",
        json={"title": "Славьте"},
        headers=headers,
    )
    assert song_resp.status_code == 201, song_resp.text
    song_id = song_resp.json()["id"]

    version_resp = await client.post(
        f"/api/v1/teams/{team_a}/songs/{song_id}/versions",
        json={"content": "[G] Славьте Господа", "key": "G", "is_primary": True},
        headers=headers,
    )
    assert version_resp.status_code == 201, version_resp.text

    source_resp = await client.post(
        f"/api/v1/teams/{team_a}/songs/{song_id}/sources",
        json={"type": "youtube", "url": "https://example.com/video"},
        headers=headers,
    )
    assert source_resp.status_code == 201, source_resp.text

    copy_resp = await client.post(
        f"/api/v1/teams/{team_a}/songs/{song_id}/copy",
        json={"target_team_id": team_b},
        headers=headers,
    )
    assert copy_resp.status_code == 201, copy_resp.text
    copied = copy_resp.json()
    assert copied["team_id"] == team_b
    assert copied["title"] == "Славьте"

    detail_resp = await client.get(
        f"/api/v1/teams/{team_b}/songs/{copied['id']}",
        headers=headers,
    )
    assert detail_resp.status_code == 200, detail_resp.text
    detail = detail_resp.json()
    assert len(detail["versions"]) == 1
    assert detail["versions"][0]["content"] == "[G] Славьте Господа"
    assert len(detail["sources"]) == 1


@pytest.mark.asyncio
async def test_require_feature_blocks_on_free_when_enforced(
    client: AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """На free-тарифе song_transfer недоступен при включённом enforcement."""
    monkeypatch.setenv("BILLING_ENFORCED", "true")
    get_settings.cache_clear()

    headers = auth_headers(await login(client, "owner_billing_s4"))
    team_id = await create_team(client, headers, "Billing team")

    with pytest.raises(PermissionDeniedError):
        await billing_service.require_feature(
            db_session,
            team_id=uuid.UUID(team_id),
            feature="song_transfer",
        )


@pytest.mark.asyncio
async def test_check_limit_raises_when_enforced(
    client: AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """При enforcement превышение max_songs блокируется."""
    monkeypatch.setenv("BILLING_ENFORCED", "true")
    get_settings.cache_clear()

    headers = auth_headers(await login(client, "owner_limit_s4"))
    team_id = await create_team(client, headers, "Limit team")

    with pytest.raises(LimitReachedError):
        await billing_service.check_limit(
            db_session,
            team_id=uuid.UUID(team_id),
            resource="max_songs",
            increment=999,
        )
