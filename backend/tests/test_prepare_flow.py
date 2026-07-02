"""Интеграционные тесты подготовки к служению: агрегат, prefs, пометки к секциям."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.membership import Membership
from app.models.team import TeamRole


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


async def create_team(client: AsyncClient, headers: dict[str, str], name: str) -> str:
    resp = await client.post("/api/v1/teams", json={"name": name}, headers=headers)
    assert resp.status_code == 201, resp.text
    team_id: str = resp.json()["id"]
    return team_id


async def create_song(
    client: AsyncClient, headers: dict[str, str], team_id: str, title: str
) -> str:
    resp = await client.post(
        f"/api/v1/teams/{team_id}/songs", json={"title": title}, headers=headers
    )
    assert resp.status_code == 201, resp.text
    song_id: str = resp.json()["id"]
    return song_id


async def _owner_membership_id(db: AsyncSession, *, team_id: str) -> str:
    result = await db.execute(select(Membership).where(Membership.team_id == uuid.UUID(team_id)))
    membership = result.scalars().first()
    assert membership is not None
    return str(membership.id)


async def _role_id_by_name(db: AsyncSession, *, team_id: str, name: str) -> str:
    result = await db.execute(
        select(TeamRole).where(
            TeamRole.team_id == uuid.UUID(team_id),
            TeamRole.name == name,
        )
    )
    role = result.scalar_one_or_none()
    assert role is not None
    return str(role.id)


async def _create_event_with_setlist(
    client: AsyncClient,
    headers: dict[str, str],
    db: AsyncSession,
    *,
    team_id: str,
    song_id: str,
    role_name: str = "Барабаны",
) -> tuple[str, str]:
    """Создаёт событие, сет-лист, назначает владельца. Возвращает (event_id, role_id)."""
    service_dt = datetime.now(UTC) + timedelta(days=3)
    create_resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={"title": "Подготовка — тест", "service_datetime": service_dt.isoformat()},
        headers=headers,
    )
    assert create_resp.status_code == 201, create_resp.text
    event_id = create_resp.json()["id"]

    await client.post(f"/api/v1/teams/{team_id}/events/{event_id}/setlist", headers=headers)
    add_item = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist/items",
        json={"song_id": song_id, "key": "G"},
        headers=headers,
    )
    assert add_item.status_code == 201, add_item.text

    membership_id = await _owner_membership_id(db, team_id=team_id)
    role_id = await _role_id_by_name(db, team_id=team_id, name=role_name)
    assign_resp = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": membership_id, "team_role_ids": [role_id]},
        headers=headers,
    )
    assert assign_resp.status_code == 201, assign_resp.text

    return event_id, role_id


async def test_prepare_aggregate_and_section_notes(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Агрегат подготовки, визит, prefs, пометки и «Разобрал»."""
    headers = auth_headers(await login(client, "owner_prepare_1"))
    team_id = await create_team(client, headers, "Команда подготовки")
    song_id = await create_song(client, headers, team_id, "Бог так благ")
    event_id, _role_id = await _create_event_with_setlist(
        client, headers, db_session, team_id=team_id, song_id=song_id
    )

    prepare_resp = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/prepare", headers=headers
    )
    assert prepare_resp.status_code == 200, prepare_resp.text
    body = prepare_resp.json()
    assert body["summary"]["songs_total"] == 1
    assert body["summary"]["songs_ready"] == 0
    assert body["songs"][0]["prep_status"] == "not_started"

    song_detail = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/prepare/songs/{song_id}",
        headers=headers,
    )
    assert song_detail.status_code == 200, song_detail.text
    detail = song_detail.json()
    assert detail["prep_status"] == "in_progress"
    assert detail["prep_view_preset"] == "full"

    prefs_resp = await client.put(
        f"/api/v1/teams/{team_id}/songs/{song_id}/prefs",
        json={"prep_view_preset": "structure"},
        headers=headers,
    )
    assert prefs_resp.status_code == 200, prefs_resp.text
    assert prefs_resp.json()["prep_view_preset"] == "structure"

    chords_prefs_resp = await client.put(
        f"/api/v1/teams/{team_id}/songs/{song_id}/prefs",
        json={"prep_view_preset": "chords"},
        headers=headers,
    )
    assert chords_prefs_resp.status_code == 200, chords_prefs_resp.text
    assert chords_prefs_resp.json()["prep_view_preset"] == "chords"

    invalid_prefs_resp = await client.put(
        f"/api/v1/teams/{team_id}/songs/{song_id}/prefs",
        json={"prep_view_preset": "not_a_preset"},
        headers=headers,
    )
    assert invalid_prefs_resp.status_code == 422, invalid_prefs_resp.text

    note_resp = await client.put(
        f"/api/v1/teams/{team_id}/songs/{song_id}/section-notes/0",
        json={"section_title": "Припев", "note": "брейк с 16"},
        headers=headers,
    )
    assert note_resp.status_code == 200, note_resp.text
    note_body = note_resp.json()
    assert note_body["note"] == "брейк с 16"
    assert note_body["updated_at"]

    note_update = await client.put(
        f"/api/v1/teams/{team_id}/songs/{song_id}/section-notes/0",
        json={"section_title": "Припев", "note": "брейк с 16, тише"},
        headers=headers,
    )
    assert note_update.status_code == 200, note_update.text
    assert note_update.json()["updated_at"]

    ready_resp = await client.put(
        f"/api/v1/teams/{team_id}/events/{event_id}/prepare/songs/{song_id}/status",
        json={"status": "ready"},
        headers=headers,
    )
    assert ready_resp.status_code == 200, ready_resp.text
    assert ready_resp.json()["prep_status"] == "ready"

    prepare_after = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/prepare", headers=headers
    )
    assert prepare_after.json()["summary"]["songs_ready"] == 1


async def test_prepare_materials_filtered_by_event_roles(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Материалы на экране подготовки фильтруются по функциям на событии, не по профилю."""
    headers = auth_headers(await login(client, "owner_prepare_2"))
    team_id = await create_team(client, headers, "Команда ролей prepare")
    song_id = await create_song(client, headers, team_id, "Океаны")

    drums_role = await _role_id_by_name(db_session, team_id=team_id, name="Барабаны")
    vocal_role = await _role_id_by_name(db_session, team_id=team_id, name="Вокал")

    await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials",
        json={
            "kind": "note",
            "title": "Барабаны",
            "note": "для барабанов",
            "team_role_id": drums_role,
        },
        headers=headers,
    )
    await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials",
        json={
            "kind": "note",
            "title": "Вокал",
            "note": "для вокала",
            "team_role_id": vocal_role,
        },
        headers=headers,
    )

    event_id, _ = await _create_event_with_setlist(
        client,
        headers,
        db_session,
        team_id=team_id,
        song_id=song_id,
        role_name="Вокал",
    )

    detail = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/prepare/songs/{song_id}",
        headers=headers,
    )
    assert detail.status_code == 200, detail.text
    titles = {m["title"] for m in detail.json()["materials"]}
    assert titles == {"Вокал"}


async def test_song_prep_context_with_and_without_active_event(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """prep-context: prefs и заметки всегда; active_event при назначении на будущее служение."""
    headers = auth_headers(await login(client, "owner_prep_ctx_1"))
    team_id = await create_team(client, headers, "Команда prep-context")
    song_id = await create_song(client, headers, team_id, "Великий Бог")

    ctx_before = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}/prep-context",
        headers=headers,
    )
    assert ctx_before.status_code == 200, ctx_before.text
    body = ctx_before.json()
    assert body["prep_view_preset"] == "full"
    assert body["section_notes"] == []
    assert body["active_event"] is None

    event_id, _ = await _create_event_with_setlist(
        client, headers, db_session, team_id=team_id, song_id=song_id
    )

    ctx_after = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}/prep-context",
        headers=headers,
    )
    assert ctx_after.status_code == 200, ctx_after.text
    active = ctx_after.json()["active_event"]
    assert active is not None
    assert active["event_id"] == event_id
    assert active["prep_status"] == "in_progress"
    assert active["key"] == "G"
