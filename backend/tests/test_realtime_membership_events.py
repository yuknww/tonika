"""Realtime-события членства публикуются сервисами, а не роутерами.

Проверяем через шину FakeRedis: принятие приглашения, смена функций и удаление участника
оставляют в `realtime:bus` конверты нужного типа с правильными адресатами.
"""

from __future__ import annotations

import json
import uuid
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.membership import Membership
from app.models.team import TeamRole
from app.models.user import User
from app.realtime.types import RealtimeEventType

BUS = "realtime:bus"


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


async def _login(client: AsyncClient, init_data: str) -> dict[str, str]:
    resp = await client.post("/api/v1/auth/telegram", json={"init_data": init_data})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


async def _create_team(client: AsyncClient, headers: dict[str, str]) -> str:
    resp = await client.post("/api/v1/teams", json={"name": "Realtime team"}, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


async def _join(client: AsyncClient, owner_headers: dict[str, str], team_id: str, tg: str) -> str:
    """Приглашает участника и возвращает его membership_id."""
    invite = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    assert invite.status_code == 201, invite.text
    member_headers = await _login(client, tg)
    accept = await client.post(
        f"/api/v1/invites/{invite.json()['token']}/accept", headers=member_headers
    )
    assert accept.status_code == 200, accept.text
    return str(accept.json()["id"])


async def _user_id(db: AsyncSession, tg: str) -> uuid.UUID:
    result = await db.execute(select(User).where(User.display_name == f"User {tg}"))
    return result.scalar_one().id


async def _first_role_id(db: AsyncSession, team_id: str) -> str:
    result = await db.execute(
        select(TeamRole).where(TeamRole.team_id == uuid.UUID(team_id)).order_by(TeamRole.sort_order)
    )
    return str(result.scalars().first().id)  # type: ignore[union-attr]


def _envelopes(redis_fake: Any, event_type: RealtimeEventType) -> list[dict[str, Any]]:
    messages = [json.loads(m) for m in redis_fake._pubsub_queues.get(BUS, [])]
    return [m for m in messages if m["event"]["type"] == event_type]


async def test_accept_invite_publishes_membership_joined(
    client: AsyncClient, db_session: AsyncSession, redis_fake: Any
) -> None:
    owner = await _login(client, "rt_owner_1")
    team_id = await _create_team(client, owner)

    await _join(client, owner, team_id, "rt_member_1")

    joined = _envelopes(redis_fake, RealtimeEventType.MEMBERSHIP_JOINED)
    member_id = await _user_id(db_session, "rt_member_1")
    targets = {(m["target_type"], m["target_id"]) for m in joined}
    assert ("user", str(member_id)) in targets, "участник должен получить событие лично"
    assert ("team", team_id) in targets, "команда должна получить широковещательное событие"
    # SSE-подписчик обновляет снимок команд по payload.user_id — он обязан быть на месте.
    assert all(m["event"]["payload"]["user_id"] == str(member_id) for m in joined)


async def test_update_roles_publishes_roles_changed(
    client: AsyncClient, db_session: AsyncSession, redis_fake: Any
) -> None:
    owner = await _login(client, "rt_owner_2")
    team_id = await _create_team(client, owner)
    membership_id = await _join(client, owner, team_id, "rt_member_2")
    role_id = await _first_role_id(db_session, team_id)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{membership_id}",
        json={"roles": [{"team_role_id": role_id, "kind": "primary"}]},
        headers=owner,
    )
    assert resp.status_code == 200, resp.text

    changed = _envelopes(redis_fake, RealtimeEventType.MEMBERSHIP_ROLES_CHANGED)
    member_id = await _user_id(db_session, "rt_member_2")
    owner_id = await _user_id(db_session, "rt_owner_2")
    targets = {(m["target_type"], m["target_id"]) for m in changed}
    assert ("user", str(member_id)) in targets
    assert ("team", team_id) in targets
    team_msg = next(m for m in changed if m["target_type"] == "team")
    assert team_msg["exclude_user_id"] == str(member_id), (
        "адресат исключён из бродкаста — личный конверт он уже получил"
    )
    assert owner_id is not None


async def test_remove_member_publishes_membership_removed(
    client: AsyncClient, db_session: AsyncSession, redis_fake: Any
) -> None:
    owner = await _login(client, "rt_owner_3")
    team_id = await _create_team(client, owner)
    membership_id = await _join(client, owner, team_id, "rt_member_3")

    resp = await client.delete(f"/api/v1/teams/{team_id}/members/{membership_id}", headers=owner)
    assert resp.status_code == 204, resp.text

    removed = _envelopes(redis_fake, RealtimeEventType.MEMBERSHIP_REMOVED)
    member_id = await _user_id(db_session, "rt_member_3")
    targets = {(m["target_type"], m["target_id"]) for m in removed}
    assert ("user", str(member_id)) in targets, "удалённый участник узнаёт об этом лично"
    assert ("team", team_id) in targets
    team_msg = next(m for m in removed if m["target_type"] == "team")
    assert team_msg["exclude_user_id"] == str(member_id), (
        "адресат исключён из бродкаста — личный конверт он уже получил"
    )
    assert all(m["event"]["payload"]["member_name"] == "User rt_member_3" for m in removed)

    still_there = await db_session.execute(
        select(Membership).where(Membership.id == uuid.UUID(membership_id))
    )
    assert still_there.scalar_one_or_none() is None
