"""Интеграционные тесты Этапа 1: события, назначения, песни и сет-листы."""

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

# ---------------------------------------------------------------------------
# Вспомогательные функции (как в test_api_flow)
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
    """init_data используется напрямую как telegram_id."""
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
# События и назначения
# ---------------------------------------------------------------------------


async def test_event_assignment_and_status(client: AsyncClient, db_session: AsyncSession) -> None:
    """Создание события, назначение участника с функцией и смена статуса участия."""
    headers = auth_headers(await login(client, "owner_event_s1"))
    team_id = await create_team(client, headers, "Команда событий")

    service_dt = datetime.now(UTC) + timedelta(days=3)
    create_resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={"title": "Воскресное служение", "service_datetime": service_dt.isoformat()},
        headers=headers,
    )
    assert create_resp.status_code == 201, create_resp.text
    event_id = create_resp.json()["id"]

    list_resp = await client.get(f"/api/v1/teams/{team_id}/events", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1

    membership_id = await _owner_membership_id(db_session, team_id=team_id)
    role_id = await _a_team_role_id(db_session, team_id=team_id)

    assign_resp = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": membership_id, "team_role_ids": [role_id]},
        headers=headers,
    )
    assert assign_resp.status_code == 201, assign_resp.text
    assignment = assign_resp.json()
    assert assignment["status"] == "pending"
    assert len(assignment["roles"]) == 1
    assignment_id = assignment["id"]

    # Повторное назначение того же участника -> 409
    dup_resp = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": membership_id},
        headers=headers,
    )
    assert dup_resp.status_code == 409, dup_resp.text

    status_resp = await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed", "comment": "Буду"},
        headers=headers,
    )
    assert status_resp.status_code == 200, status_resp.text
    assert status_resp.json()["status"] == "confirmed"

    detail_resp = await client.get(f"/api/v1/teams/{team_id}/events/{event_id}", headers=headers)
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert len(detail["assignments"]) == 1
    assert detail["assignments"][0]["status"] == "confirmed"


async def test_list_team_roles(client: AsyncClient) -> None:
    """GET /teams/{id}/roles отдаёт стандартные функции команды участнику."""
    headers = auth_headers(await login(client, "owner_roles_s1"))
    team_id = await create_team(client, headers, "Команда функций")

    resp = await client.get(f"/api/v1/teams/{team_id}/roles", headers=headers)
    assert resp.status_code == 200, resp.text
    roles = resp.json()
    # При создании команды генерируются стандартные функции
    assert len(roles) == 11
    names = {r["name"] for r in roles}
    assert "Клавиши" in names
    assert {"id", "name", "is_default", "sort_order"} <= roles[0].keys()
    names = [r["name"] for r in roles]
    assert names == sorted(names)


async def test_list_team_roles_forbidden_for_non_member(client: AsyncClient) -> None:
    """Не-участник команды не видит её функции (403)."""
    owner_headers = auth_headers(await login(client, "owner_roles_perm"))
    team_id = await create_team(client, owner_headers, "Закрытая команда функций")

    outsider_headers = auth_headers(await login(client, "outsider_roles_perm"))
    resp = await client.get(f"/api/v1/teams/{team_id}/roles", headers=outsider_headers)
    assert resp.status_code == 403, resp.text


async def test_event_series_generation(client: AsyncClient) -> None:
    """Генерация серии создаёт N событий с шагом интервала."""
    headers = auth_headers(await login(client, "owner_series_s1"))
    team_id = await create_team(client, headers, "Команда серий")

    first_dt = datetime.now(UTC) + timedelta(days=1)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events/series",
        json={
            "title": "Спевка",
            "first_service_datetime": first_dt.isoformat(),
            "interval_days": 7,
            "count": 4,
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    events = resp.json()
    assert len(events) == 4
    assert all(e["series_id"] is not None for e in events)


async def test_member_cannot_create_event(client: AsyncClient) -> None:
    """Участник с access_level=member не может создавать события (403)."""
    owner_headers = auth_headers(await login(client, "owner_evt_perm"))
    team_id = await create_team(client, owner_headers, "Команда прав событий")

    invite_resp = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    token = invite_resp.json()["token"]

    member_headers = auth_headers(await login(client, "member_evt_perm"))
    await client.post(f"/api/v1/invites/{token}/accept", headers=member_headers)

    service_dt = datetime.now(UTC) + timedelta(days=2)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={"title": "Нельзя", "service_datetime": service_dt.isoformat()},
        headers=member_headers,
    )
    assert resp.status_code == 403, resp.text


# ---------------------------------------------------------------------------
# Песни
# ---------------------------------------------------------------------------


async def test_song_crud_with_version_and_source(client: AsyncClient) -> None:
    """Создание песни, версии (ChordPro), источника и детальный просмотр."""
    headers = auth_headers(await login(client, "owner_song_s1"))
    team_id = await create_team(client, headers, "Команда песен")

    create_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs",
        json={"title": "Великий Бог", "default_key": "G", "tags": ["поклонение"]},
        headers=headers,
    )
    assert create_resp.status_code == 201, create_resp.text
    song_id = create_resp.json()["id"]

    version_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/versions",
        json={"content": "[G]Великий [C]Бог", "key": "G", "is_primary": True},
        headers=headers,
    )
    assert version_resp.status_code == 201, version_resp.text

    source_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/{song_id}/sources",
        json={"type": "youtube", "url": "https://youtu.be/example"},
        headers=headers,
    )
    assert source_resp.status_code == 201, source_resp.text

    detail_resp = await client.get(f"/api/v1/teams/{team_id}/songs/{song_id}", headers=headers)
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert len(detail["versions"]) == 1
    assert detail["versions"][0]["is_primary"] is True
    assert len(detail["sources"]) == 1

    search_resp = await client.get(f"/api/v1/teams/{team_id}/songs?q=Великий", headers=headers)
    assert search_resp.status_code == 200
    assert len(search_resp.json()) == 1

    usage_resp = await client.get(f"/api/v1/teams/{team_id}/usage", headers=headers)
    assert usage_resp.json()["song_count"] == 1


async def test_song_list_includes_last_sung_at(client: AsyncClient) -> None:
    """В списке песен — last_sung_at по прошедшему служению; будущие не считаются."""
    headers = auth_headers(await login(client, "owner_last_sung"))
    team_id = await create_team(client, headers, "Команда last sung")

    sung_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/songs",
            json={"title": "Пели раньше"},
            headers=headers,
        )
    ).json()["id"]
    never_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/songs",
            json={"title": "Ещё не пели"},
            headers=headers,
        )
    ).json()["id"]

    past_dt = datetime.now(UTC) - timedelta(days=10)
    past_event_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/events",
            json={
                "title": "Прошлое служение",
                "type": "service",
                "service_datetime": past_dt.isoformat(),
            },
            headers=headers,
        )
    ).json()["id"]
    await client.post(f"/api/v1/teams/{team_id}/events/{past_event_id}/setlist", headers=headers)
    await client.post(
        f"/api/v1/teams/{team_id}/events/{past_event_id}/setlist/items",
        json={"song_id": sung_id, "key": "G"},
        headers=headers,
    )

    future_dt = datetime.now(UTC) + timedelta(days=7)
    future_event_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/events",
            json={
                "title": "Будущее служение",
                "type": "service",
                "service_datetime": future_dt.isoformat(),
            },
            headers=headers,
        )
    ).json()["id"]
    await client.post(f"/api/v1/teams/{team_id}/events/{future_event_id}/setlist", headers=headers)
    await client.post(
        f"/api/v1/teams/{team_id}/events/{future_event_id}/setlist/items",
        json={"song_id": never_id, "key": "A"},
        headers=headers,
    )

    list_resp = await client.get(f"/api/v1/teams/{team_id}/songs", headers=headers)
    assert list_resp.status_code == 200
    by_id = {row["id"]: row for row in list_resp.json()}

    assert by_id[sung_id]["last_sung_at"] is not None
    sung_at = datetime.fromisoformat(by_id[sung_id]["last_sung_at"])
    assert abs((sung_at - past_dt).total_seconds()) < 2

    assert by_id[never_id]["last_sung_at"] is None

    detail_resp = await client.get(f"/api/v1/teams/{team_id}/songs/{sung_id}", headers=headers)
    assert detail_resp.status_code == 200
    assert detail_resp.json()["last_sung_at"] is not None


# ---------------------------------------------------------------------------
# Сет-лист
# ---------------------------------------------------------------------------


async def test_setlist_items_and_reorder(client: AsyncClient) -> None:
    """Создание сет-листа, добавление позиций, перестановка и удаление."""
    headers = auth_headers(await login(client, "owner_setlist_s1"))
    team_id = await create_team(client, headers, "Команда сет-листа")

    service_dt = datetime.now(UTC) + timedelta(days=5)
    event_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/events",
            json={"title": "Служение", "service_datetime": service_dt.isoformat()},
            headers=headers,
        )
    ).json()["id"]

    song_ids = []
    for title in ("Песня А", "Песня Б"):
        resp = await client.post(
            f"/api/v1/teams/{team_id}/songs",
            json={"title": title},
            headers=headers,
        )
        song_ids.append(resp.json()["id"])

    setlist_resp = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist", headers=headers
    )
    assert setlist_resp.status_code == 201, setlist_resp.text

    for song_id in song_ids:
        item_resp = await client.post(
            f"/api/v1/teams/{team_id}/events/{event_id}/setlist/items",
            json={"song_id": song_id, "key": "A"},
            headers=headers,
        )
        assert item_resp.status_code == 201, item_resp.text

    get_resp = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist", headers=headers
    )
    items = get_resp.json()["items"]
    assert [i["position"] for i in items] == [0, 1]
    first_item_id = items[0]["id"]

    move_resp = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist/items/{first_item_id}/move",
        json={"direction": "down"},
        headers=headers,
    )
    assert move_resp.status_code == 200, move_resp.text
    moved_items = move_resp.json()["items"]
    # Первая песня переместилась на позицию 1
    moved = next(i for i in moved_items if i["id"] == first_item_id)
    assert moved["position"] == 1

    del_resp = await client.delete(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist/items/{first_item_id}",
        headers=headers,
    )
    assert del_resp.status_code == 204

    final_resp = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist", headers=headers
    )
    assert len(final_resp.json()["items"]) == 1


async def test_public_setlist_requires_publish(client: AsyncClient) -> None:
    """Публичный эндпоинт доступен без auth только для опубликованного сет-листа."""
    headers = auth_headers(await login(client, "owner_public_sl"))
    team_id = await create_team(client, headers, "Публичный сет-лист")

    service_dt = datetime.now(UTC) + timedelta(days=3)
    event_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/events",
            json={"title": "Воскресенье", "service_datetime": service_dt.isoformat()},
            headers=headers,
        )
    ).json()["id"]

    song_id = (
        await client.post(
            f"/api/v1/teams/{team_id}/songs",
            json={"title": "Славьте"},
            headers=headers,
        )
    ).json()["id"]

    await client.post(f"/api/v1/teams/{team_id}/events/{event_id}/setlist", headers=headers)
    await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist/items",
        json={"song_id": song_id, "key": "G"},
        headers=headers,
    )

    unpublished = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist", headers=headers
    )
    assert unpublished.json()["public_token"] is None

    not_public = await client.get("/api/v1/public/setlists/nonexistent-token")
    assert not_public.status_code == 404

    patch_resp = await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/setlist",
        json={"is_published": True},
        headers=headers,
    )
    assert patch_resp.status_code == 200, patch_resp.text
    public_token = patch_resp.json()["public_token"]
    assert public_token

    public_resp = await client.get(f"/api/v1/public/setlists/{public_token}")
    assert public_resp.status_code == 200, public_resp.text
    body = public_resp.json()
    assert body["event_title"] == "Воскресенье"
    assert body["team_name"] == "Публичный сет-лист"
    assert len(body["items"]) == 1
    assert body["items"][0]["song_title"] == "Славьте"
    assert body["items"][0]["key"] == "G"
