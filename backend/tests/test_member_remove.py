"""Тесты DELETE участника из команды (self-leave и leader+/owner)."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.models.team import TeamUsage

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


async def _member_count(db: AsyncSession, *, team_id: str) -> int:
    result = await db.execute(select(TeamUsage).where(TeamUsage.team_id == uuid.UUID(team_id)))
    usage = result.scalar_one_or_none()
    assert usage is not None
    return usage.member_count


# ---------------------------------------------------------------------------
# Тесты
# ---------------------------------------------------------------------------


async def test_member_self_leave(client: AsyncClient, db_session: AsyncSession) -> None:
    """Участник может покинуть команду."""
    owner_headers = auth_headers(await login(client, "owner_rm_self"))
    team_id = await create_team(client, owner_headers, "Self leave team")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_rm_self")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_rm_self"
    )
    count_before = await _member_count(db_session, team_id=team_id)

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/members/{member_id}",
        headers=member_headers,
    )
    assert resp.status_code == 204, resp.text

    count_after = await _member_count(db_session, team_id=team_id)
    assert count_after == count_before - 1

    mem_result = await db_session.execute(
        select(Membership).where(Membership.id == uuid.UUID(member_id))
    )
    assert mem_result.scalar_one_or_none() is None


async def test_leader_removes_member(client: AsyncClient, db_session: AsyncSession) -> None:
    """Лидер может удалить обычного участника."""
    owner_headers = auth_headers(await login(client, "owner_rm_leader"))
    team_id = await create_team(client, owner_headers, "Leader remove team")
    leader_headers = await _invite_member(client, owner_headers, team_id, "leader_rm_leader")
    leader_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="leader_rm_leader"
    )
    await _set_access_level(db_session, membership_id=leader_id, access_level=AccessLevel.LEADER)
    regular_headers = await _invite_member(client, owner_headers, team_id, "member_rm_regular")
    regular_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_rm_regular"
    )

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/members/{regular_id}",
        headers=leader_headers,
    )
    assert resp.status_code == 204, resp.text
    assert regular_headers  # side-effect invite


async def test_leader_cannot_remove_owner(client: AsyncClient, db_session: AsyncSession) -> None:
    """Лидер не может удалить владельца."""
    owner_headers = auth_headers(await login(client, "owner_rm_protect"))
    team_id = await create_team(client, owner_headers, "Protect owner remove")
    leader_headers = await _invite_member(client, owner_headers, team_id, "leader_rm_protect")
    leader_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="leader_rm_protect"
    )
    owner_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="owner_rm_protect"
    )
    await _set_access_level(db_session, membership_id=leader_id, access_level=AccessLevel.LEADER)

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/members/{owner_id}",
        headers=leader_headers,
    )
    assert resp.status_code == 403


async def test_leader_cannot_self_leave(client: AsyncClient, db_session: AsyncSession) -> None:
    """Модератор не может покинуть команду сам."""
    owner_headers = auth_headers(await login(client, "owner_rm_lself"))
    team_id = await create_team(client, owner_headers, "Leader self leave")
    leader_headers = await _invite_member(client, owner_headers, team_id, "leader_rm_lself")
    leader_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="leader_rm_lself"
    )
    await _set_access_level(db_session, membership_id=leader_id, access_level=AccessLevel.LEADER)

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/members/{leader_id}",
        headers=leader_headers,
    )
    assert resp.status_code == 403


async def test_owner_cannot_remove_self(client: AsyncClient, db_session: AsyncSession) -> None:
    """Владелец не может удалить себя."""
    owner_headers = auth_headers(await login(client, "owner_rm_oself"))
    team_id = await create_team(client, owner_headers, "Owner self remove")
    owner_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="owner_rm_oself"
    )

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/members/{owner_id}",
        headers=owner_headers,
    )
    assert resp.status_code == 403


async def test_member_cannot_remove_other(client: AsyncClient, db_session: AsyncSession) -> None:
    """Участник не может удалить другого участника."""
    owner_headers = auth_headers(await login(client, "owner_rm_other"))
    team_id = await create_team(client, owner_headers, "Member remove other")
    member_a = await _invite_member(client, owner_headers, team_id, "member_rm_a")
    await _invite_member(client, owner_headers, team_id, "member_rm_b")
    member_b_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_rm_b"
    )

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/members/{member_b_id}",
        headers=member_a,
    )
    assert resp.status_code == 403
