"""Интеграционные тесты личной кросс-командной Главной `GET /me/home`.

Проверяют, что пользователь, состоящий в двух командах, видит ближайшее событие из
ЛЮБОЙ из них, а блоки «ждёт ответа» и «моя неделя» помечены своими командами.
"""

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
    """init_data используется напрямую как telegram_id (без проверки подписи)."""
    monkeypatch.setattr(
        "app.services.auth_service.verify_init_data",
        lambda init_data, *, bot_token, max_age_seconds=86400: _make_fake_verify(init_data),
    )


async def _login(client: AsyncClient, init_data: str) -> tuple[str, str]:
    """Логинится и возвращает (access_token, user_id)."""
    resp = await client.post("/api/v1/auth/telegram", json={"init_data": init_data})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return data["access_token"], data["user"]["id"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _create_team(client: AsyncClient, headers: dict[str, str], name: str) -> str:
    resp = await client.post("/api/v1/teams", json={"name": name}, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


async def _create_event(
    client: AsyncClient, headers: dict[str, str], team_id: str, *, service_in_hours: float
) -> str:
    service_dt = datetime.now(UTC) + timedelta(hours=service_in_hours)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={"title": "Служение", "service_datetime": service_dt.isoformat()},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


async def _team_role_id(db: AsyncSession, *, team_id: str) -> str:
    result = await db.execute(select(TeamRole).where(TeamRole.team_id == uuid.UUID(team_id)))
    role = result.scalars().first()
    assert role is not None
    return str(role.id)


async def _membership_id(db: AsyncSession, *, team_id: str, user_id: str) -> str:
    result = await db.execute(
        select(Membership).where(
            Membership.team_id == uuid.UUID(team_id),
            Membership.user_id == uuid.UUID(user_id),
        )
    )
    membership = result.scalars().first()
    assert membership is not None
    return str(membership.id)


async def _assign(
    client: AsyncClient,
    headers: dict[str, str],
    *,
    team_id: str,
    event_id: str,
    membership_id: str,
    role_id: str,
) -> None:
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": membership_id, "team_role_ids": [role_id]},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text


async def _invite_and_accept(
    client: AsyncClient,
    *,
    owner_headers: dict[str, str],
    team_id: str,
    member_headers: dict[str, str],
) -> None:
    invite = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    assert invite.status_code == 201, invite.text
    token = invite.json()["token"]
    accept = await client.post(f"/api/v1/invites/{token}/accept", headers=member_headers)
    assert accept.status_code in (200, 201), accept.text


async def test_me_home_empty_without_teams(client: AsyncClient) -> None:
    """Пользователь без команд получает пустой агрегат (без ошибок)."""
    token, _ = await _login(client, "me_home_solo")
    resp = await client.get("/api/v1/me/home", headers=_headers(token))
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["next_event"] is None
    assert data["pending"] == []
    assert data["week"] == []
    assert data["to_learn"] == []


async def test_me_home_cross_team_nearest(client: AsyncClient, db_session: AsyncSession) -> None:
    """Пользователь в 2 командах видит ближайшее служение из ЛЮБОЙ команды.

    В команде A событие через 72ч, в команде B — через 24ч. Ближайшим должно стать
    событие команды B, «моя неделя» содержит оба, «ждёт ответа» — оба назначения.
    """
    user_token, user_id = await _login(client, "me_home_user")
    other_token, _ = await _login(client, "me_home_other")
    user_headers = _headers(user_token)
    other_headers = _headers(other_token)

    # Команда A — пользователь владелец; событие позже (72ч).
    team_a = await _create_team(client, user_headers, "Команда A")
    event_a = await _create_event(client, user_headers, team_a, service_in_hours=72)
    role_a = await _team_role_id(db_session, team_id=team_a)
    mid_a = await _membership_id(db_session, team_id=team_a, user_id=user_id)
    await _assign(
        client,
        user_headers,
        team_id=team_a,
        event_id=event_a,
        membership_id=mid_a,
        role_id=role_a,
    )

    # Команда B — владелец другой; пользователь приглашён участником; событие раньше (24ч).
    team_b = await _create_team(client, other_headers, "Команда B")
    await _invite_and_accept(
        client, owner_headers=other_headers, team_id=team_b, member_headers=user_headers
    )
    event_b = await _create_event(client, other_headers, team_b, service_in_hours=24)
    role_b = await _team_role_id(db_session, team_id=team_b)
    mid_b = await _membership_id(db_session, team_id=team_b, user_id=user_id)
    await _assign(
        client,
        other_headers,
        team_id=team_b,
        event_id=event_b,
        membership_id=mid_b,
        role_id=role_b,
    )

    # /me возвращает 2 членства.
    me = await client.get("/api/v1/me", headers=user_headers)
    assert me.status_code == 200, me.text
    assert len(me.json()["memberships"]) == 2

    home = await client.get("/api/v1/me/home", headers=user_headers)
    assert home.status_code == 200, home.text
    data = home.json()

    # Ближайшее — из команды B (раньше по времени), помечено своей командой.
    assert data["next_event"] is not None
    assert data["next_event"]["event_id"] == event_b
    assert data["next_event"]["team_id"] == team_b
    assert data["next_event"]["team_name"] == "Команда B"
    assert data["next_event"]["my_status"] == "pending"

    # «Моя неделя» содержит события обеих команд.
    week_event_ids = {e["event_id"] for e in data["week"]}
    assert week_event_ids == {event_a, event_b}
    week_team_ids = {e["team_id"] for e in data["week"]}
    assert week_team_ids == {team_a, team_b}

    # «Ждёт ответа» — оба назначения (оба pending), помечены командами.
    pending_team_ids = {p["team_id"] for p in data["pending"]}
    assert pending_team_ids == {team_a, team_b}
