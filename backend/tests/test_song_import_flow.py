"""Тесты импорта песен: провайдеры и API."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.song import SongSource
from app.services.song_import.providers import holychords, paste
from tests.fixtures.song_import_samples import HOLYCHORDS_SHEET

HOLYCHORDS_HTML = f"""\
<html><head><title>Сад из развалин | Слово Жизни Music | HolyChords</title></head>
<body><pre>{HOLYCHORDS_SHEET}</pre></body></html>
"""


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
    token: str = resp.json()["access_token"]
    return token


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_holychords_provider_parses_html(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_fetch(url: str) -> str:
        return HOLYCHORDS_HTML

    monkeypatch.setattr("app.services.song_import.providers.holychords.fetch_url", fake_fetch)
    result = await holychords.parse_url("https://holychords.pro/25139")
    assert result.provider == "holychords"
    assert result.title == "Сад из развалин"
    assert "[C]" in result.chordpro_content
    assert result.confidence == "high"


@pytest.mark.asyncio
async def test_import_text_preview_and_confirm(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    token = await login(client, "import-user")
    headers = auth_headers(token)
    team_resp = await client.post("/api/v1/teams", json={"name": "Import Team"}, headers=headers)
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    preview_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/import/preview",
        json={"source": "text", "raw_text": HOLYCHORDS_SHEET},
        headers=headers,
    )
    assert preview_resp.status_code == 200, preview_resp.text
    preview = preview_resp.json()
    assert preview["provider"] == "paste"
    assert "[C]" in preview["chordpro_content"]

    confirm_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/import",
        json={
            "provider": preview["provider"],
            "title": "Сад из развалин",
            "artist": "Слово Жизни Music",
            "default_key": "C",
            "original_key": "C",
            "chordpro_content": preview["chordpro_content"],
            "source_url": "https://holychords.pro/25139",
            "tags": ["import"],
        },
        headers=headers,
    )
    assert confirm_resp.status_code == 201, confirm_resp.text
    song_id = confirm_resp.json()["id"]

    detail_resp = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}",
        headers=headers,
    )
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["title"] == "Сад из развалин"
    assert len(detail["versions"]) == 1
    assert "[C]" in detail["versions"][0]["content"]
    assert len(detail["sources"]) == 1
    assert detail["sources"][0]["url"] == "https://holychords.pro/25139"

    result = await db_session.execute(
        select(SongSource).where(SongSource.song_id == uuid.UUID(song_id))
    )
    source = result.scalar_one()
    assert "Импорт" in (source.notes or "")


def test_paste_provider() -> None:
    result = paste.parse_text(HOLYCHORDS_SHEET, title="Test Song")
    assert result.provider == "paste"
    assert "[C]" in result.chordpro_content
