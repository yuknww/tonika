"""Тесты PATCH access_level и transfer ownership."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.models.team import Team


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
    return str(resp.json()["access_token"])


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def create_team(client: AsyncClient, headers: dict[str, str], name: str) -> str:
    resp = await client.post("/api/v1/teams", json={"name": name}, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


async def _membership_id_for_user(db: AsyncSession, *, team_id: str, telegram_id: str) -> str:
    from app.models.user import User

    user_result = await db.execute(select(User).where(User.display_name == f"User {telegram_id}"))
    user = user_result.scalar_one_or_none()
    assert user is not None
    mem_result = await db.execute(
        select(Membership).where(
            Membership.team_id == uuid.UUID(team_id),
            Membership.user_id == user.id,
        )
    )
    membership = mem_result.scalar_one_or_none()
    assert membership is not None
    return str(membership.id)


async def _invite_member(
    client: AsyncClient, owner_headers: dict[str, str], team_id: str, init_data: str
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


async def _set_access_level(
    db: AsyncSession, *, membership_id: str, access_level: AccessLevel
) -> None:
    result = await db.execute(select(Membership).where(Membership.id == uuid.UUID(membership_id)))
    membership = result.scalar_one()
    membership.access_level = access_level.value
    await db.commit()


@pytest.mark.asyncio
async def test_owner_changes_member_to_song_editor(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    owner_headers = auth_headers(await login(client, "access_owner_1"))
    team_id = await create_team(client, owner_headers, "Access Team")
    await _invite_member(client, owner_headers, team_id, "access_member_1")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="access_member_1"
    )

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}/access",
        json={"access_level": "song_editor"},
        headers=owner_headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["access_level"] == "song_editor"


@pytest.mark.asyncio
async def test_member_cannot_change_access(client: AsyncClient, db_session: AsyncSession) -> None:
    owner_headers = auth_headers(await login(client, "access_owner_2"))
    team_id = await create_team(client, owner_headers, "Access Team 2")
    member_headers = await _invite_member(client, owner_headers, team_id, "access_member_2")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="access_member_2"
    )

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}/access",
        json={"access_level": "leader"},
        headers=member_headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_owner_cannot_change_self(client: AsyncClient) -> None:
    owner_headers = auth_headers(await login(client, "access_owner_3"))
    team_id = await create_team(client, owner_headers, "Access Team 3")
    members = await client.get(f"/api/v1/teams/{team_id}/members", headers=owner_headers)
    owner_member = next(m for m in members.json() if m["access_level"] == "owner")

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{owner_member['membership_id']}/access",
        json={"access_level": "member"},
        headers=owner_headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_owner_cannot_assign_owner_level(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    owner_headers = auth_headers(await login(client, "access_owner_4"))
    team_id = await create_team(client, owner_headers, "Access Team 4")
    await _invite_member(client, owner_headers, team_id, "access_member_4")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="access_member_4"
    )

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}/access",
        json={"access_level": "owner"},
        headers=owner_headers,
    )
    assert resp.status_code in {400, 422}


@pytest.mark.asyncio
async def test_demote_leader_to_member(client: AsyncClient, db_session: AsyncSession) -> None:
    owner_headers = auth_headers(await login(client, "access_owner_5"))
    team_id = await create_team(client, owner_headers, "Access Team 5")
    await _invite_member(client, owner_headers, team_id, "access_leader_5")
    leader_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="access_leader_5"
    )
    await _set_access_level(db_session, membership_id=leader_id, access_level=AccessLevel.LEADER)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{leader_id}/access",
        json={"access_level": "member"},
        headers=owner_headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["access_level"] == "member"


@pytest.mark.asyncio
async def test_transfer_ownership(client: AsyncClient, db_session: AsyncSession) -> None:
    owner_headers = auth_headers(await login(client, "access_owner_6"))
    team_id = await create_team(client, owner_headers, "Transfer Team")
    await _invite_member(client, owner_headers, team_id, "access_new_owner_6")
    new_owner_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="access_new_owner_6"
    )

    resp = await client.post(
        f"/api/v1/teams/{team_id}/transfer-ownership",
        json={"membership_id": new_owner_id},
        headers=owner_headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["access_level"] == "owner"

    team_row = await db_session.execute(select(Team).where(Team.id == uuid.UUID(team_id)))
    team = team_row.scalar_one()
    new_owner_mem = await db_session.execute(
        select(Membership).where(Membership.id == uuid.UUID(new_owner_id))
    )
    new_owner = new_owner_mem.scalar_one()
    assert team.owner_user_id == new_owner.user_id


@pytest.mark.asyncio
async def test_transfer_ownership_to_self_forbidden(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    owner_headers = auth_headers(await login(client, "access_owner_7"))
    team_id = await create_team(client, owner_headers, "Transfer Team 2")
    members = await client.get(f"/api/v1/teams/{team_id}/members", headers=owner_headers)
    owner_member = next(m for m in members.json() if m["access_level"] == "owner")

    resp = await client.post(
        f"/api/v1/teams/{team_id}/transfer-ownership",
        json={"membership_id": owner_member["membership_id"]},
        headers=owner_headers,
    )
    assert resp.status_code == 403
