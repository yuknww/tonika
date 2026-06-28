"""Интеграционные тесты Этапа 2: материалы, прогресс, файлы и live mode."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.enums import SubscriptionPlan
from app.models.membership import Membership
from app.models.team import Team, TeamRole
from app.models.user import Subscription

# ---------------------------------------------------------------------------
# Вспомогательные функции
# ---------------------------------------------------------------------------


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


async def _set_team_plan(db: AsyncSession, *, team_id: str, plan: str) -> None:
    """Меняет тариф владельца команды (для тестов файлового хранилища)."""
    team = await db.get(Team, uuid.UUID(team_id))
    assert team is not None
    result = await db.execute(
        select(Subscription).where(Subscription.owner_user_id == team.owner_user_id)
    )
    subscription = result.scalar_one()
    subscription.plan = plan
    await db.flush()


async def _owner_membership_id(db: AsyncSession, *, team_id: str) -> str:
    result = await db.execute(select(Membership).where(Membership.team_id == uuid.UUID(team_id)))
    membership = result.scalars().first()
    assert membership is not None
    return str(membership.id)


async def _a_team_role_id(db: AsyncSession, *, team_id: str) -> str:
    result = await db.execute(select(TeamRole).where(TeamRole.team_id == uuid.UUID(team_id)))
    role = result.scalars().first()
    assert role is not None
    return str(role.id)


# ---------------------------------------------------------------------------
# Материалы и прогресс
# ---------------------------------------------------------------------------


async def test_material_link_and_progress(client: AsyncClient) -> None:
    """Общий материал-ссылка виден в «моих разборах», прогресс обновляется."""
    headers = auth_headers(await login(client, "owner_mat_s2"))
    team_id = await create_team(client, headers, "Команда материалов")
    song_id = await create_song(client, headers, team_id, "Песня с разбором")

    mat_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials",
        json={"kind": "youtube", "title": "Разбор на YouTube", "url": "https://youtu.be/x"},
        headers=headers,
    )
    assert mat_resp.status_code == 201, mat_resp.text
    material_id = mat_resp.json()["id"]

    mine_resp = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials/mine", headers=headers
    )
    assert mine_resp.status_code == 200
    mine = mine_resp.json()
    assert len(mine) == 1
    assert mine[0]["progress"] == "not_opened"

    prog_resp = await client.put(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials/{material_id}/progress",
        json={"status": "done"},
        headers=headers,
    )
    assert prog_resp.status_code == 200, prog_resp.text
    assert prog_resp.json()["status"] == "done"

    mine_resp2 = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials/mine", headers=headers
    )
    assert mine_resp2.json()[0]["progress"] == "done"


async def test_role_material_hidden_without_role(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Материал под функцию не виден участнику без этой функции, но виден в общем списке."""
    headers = auth_headers(await login(client, "owner_mat_role_s2"))
    team_id = await create_team(client, headers, "Команда ролевых разборов")
    song_id = await create_song(client, headers, team_id, "Песня для барабанов")
    role_id = await _a_team_role_id(db_session, team_id=team_id)

    mat_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials",
        json={
            "kind": "pdf",
            "title": "Партия барабанов",
            "url": "https://example.com/drums.pdf",
            "team_role_id": role_id,
        },
        headers=headers,
    )
    assert mat_resp.status_code == 201, mat_resp.text

    # Общий список содержит материал
    all_resp = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials", headers=headers
    )
    assert len(all_resp.json()) == 1

    # «Мои разборы» владельца (без этой функции) — пусто
    mine_resp = await client.get(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials/mine", headers=headers
    )
    assert mine_resp.json() == []


async def test_material_requires_url_or_file(client: AsyncClient) -> None:
    """Не-заметка без url и file_id отклоняется (422)."""
    headers = auth_headers(await login(client, "owner_mat_val_s2"))
    team_id = await create_team(client, headers, "Команда валидации")
    song_id = await create_song(client, headers, team_id, "Песня")

    resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials",
        json={"kind": "pdf", "title": "Без ссылки"},
        headers=headers,
    )
    assert resp.status_code == 422, resp.text


# ---------------------------------------------------------------------------
# Файлы
# ---------------------------------------------------------------------------


async def test_file_register_and_usage(client: AsyncClient, db_session: AsyncSession) -> None:
    """Регистрация файла увеличивает storage_bytes и позволяет привязать материал."""
    headers = auth_headers(await login(client, "owner_file_s2"))
    team_id = await create_team(client, headers, "Команда файлов")
    await _set_team_plan(db_session, team_id=team_id, plan=SubscriptionPlan.TEAM)
    song_id = await create_song(client, headers, team_id, "Песня с файлом")
    s3_key = f"teams/{team_id}/{uuid.uuid4()}/drums.pdf"

    file_resp = await client.post(
        f"/api/v1/teams/{team_id}/files",
        json={
            "s3_key": s3_key,
            "original_name": "drums.pdf",
            "content_type": "application/pdf",
            "size_bytes": 2048,
        },
        headers=headers,
    )
    assert file_resp.status_code == 201, file_resp.text
    file_id = file_resp.json()["id"]

    usage_resp = await client.get(f"/api/v1/teams/{team_id}/usage", headers=headers)
    assert usage_resp.json()["storage_bytes"] == 2048

    mat_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials",
        json={"kind": "pdf", "title": "Ноты", "file_id": file_id},
        headers=headers,
    )
    assert mat_resp.status_code == 201, mat_resp.text
    assert mat_resp.json()["file_id"] == file_id


async def test_file_upload_blocked_on_free_plan(client: AsyncClient) -> None:
    """На Free presigned URL и регистрация файла недоступны."""
    headers = auth_headers(await login(client, "owner_file_free"))
    team_id = await create_team(client, headers, "Free файлы")

    upload_resp = await client.post(
        f"/api/v1/teams/{team_id}/files/upload-url",
        json={
            "original_name": "drums.pdf",
            "content_type": "application/pdf",
            "size_bytes": 1024,
        },
        headers=headers,
    )
    assert upload_resp.status_code == 403, upload_resp.text

    register_resp = await client.post(
        f"/api/v1/teams/{team_id}/files",
        json={
            "s3_key": f"teams/{team_id}/{uuid.uuid4()}/drums.pdf",
            "original_name": "drums.pdf",
            "content_type": "application/pdf",
            "size_bytes": 1024,
        },
        headers=headers,
    )
    assert register_resp.status_code == 403, register_resp.text


async def test_file_upload_url_and_download(client: AsyncClient, db_session: AsyncSession) -> None:
    """Team+ выдаёт presigned URL; member может скачать зарегистрированный файл."""
    headers = auth_headers(await login(client, "owner_file_url"))
    team_id = await create_team(client, headers, "Team файлы")
    await _set_team_plan(db_session, team_id=team_id, plan=SubscriptionPlan.TEAM)

    upload_resp = await client.post(
        f"/api/v1/teams/{team_id}/files/upload-url",
        json={
            "original_name": "part.pdf",
            "content_type": "application/pdf",
            "size_bytes": 512,
        },
        headers=headers,
    )
    assert upload_resp.status_code == 200, upload_resp.text
    body = upload_resp.json()
    assert body["upload_url"]
    assert body["s3_key"].startswith(f"teams/{team_id}/")

    register_resp = await client.post(
        f"/api/v1/teams/{team_id}/files",
        json={
            "s3_key": body["s3_key"],
            "original_name": "part.pdf",
            "content_type": "application/pdf",
            "size_bytes": 512,
        },
        headers=headers,
    )
    assert register_resp.status_code == 201, register_resp.text
    file_id = register_resp.json()["id"]

    download_resp = await client.get(f"/api/v1/files/{file_id}", headers=headers)
    assert download_resp.status_code == 200, download_resp.text
    assert download_resp.json()["download_url"]


# ---------------------------------------------------------------------------
# Live mode
# ---------------------------------------------------------------------------


async def test_live_endpoint(client: AsyncClient, db_session: AsyncSession) -> None:
    """GET .../live отдаёт песни с ChordPro, ролевые подсказки и мои функции."""
    headers = auth_headers(await login(client, "owner_live_s2"))
    team_id = await create_team(client, headers, "Команда live")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    membership_id = await _owner_membership_id(db_session, team_id=team_id)

    # Песня с основной версией
    song_id = await create_song(client, headers, team_id, "Великий Бог")
    await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/versions",
        json={"content": "[G]Великий [C]Бог", "key": "G", "is_primary": True},
        headers=headers,
    )
    # Ролевая подсказка (заметка) для песни
    await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/materials",
        json={"kind": "note", "title": "Вступление 4 такта", "note": "Тихо начинаем"},
        headers=headers,
    )

    # Событие + сет-лист + позиция
    service_dt = datetime.now(UTC) + timedelta(days=2)
    event_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/events",
            json={"title": "Служение", "service_datetime": service_dt.isoformat()},
            headers=headers,
        )
    ).json()["id"]

    await client.post(f"/api/v1/teams/{team_id}/events/{event_id}/setlist", headers=headers)
    await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist/items",
        json={"song_id": song_id, "key": "A"},
        headers=headers,
    )

    # Назначаем владельца на событие с функцией
    await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": membership_id, "team_role_ids": [role_id]},
        headers=headers,
    )

    live_resp = await client.get(f"/api/v1/teams/{team_id}/events/{event_id}/live", headers=headers)
    assert live_resp.status_code == 200, live_resp.text
    live = live_resp.json()
    assert len(live["songs"]) == 1
    song = live["songs"][0]
    assert song["content"] == "[G]Великий [C]Бог"
    assert song["key"] == "A"  # тональность на служение перекрывает default
    assert len(song["hints"]) == 1
    assert song["hints"][0]["title"] == "Вступление 4 такта"
    assert role_id in live["my_role_ids"]
