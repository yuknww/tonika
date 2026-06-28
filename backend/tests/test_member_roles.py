"""Тесты PATCH функций участника (self-service и leader+)."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.models.team import TeamRole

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


async def _team_role_ids(db: AsyncSession, *, team_id: str, limit: int = 2) -> list[str]:
    result = await db.execute(
        select(TeamRole)
        .where(TeamRole.team_id == uuid.UUID(team_id))
        .order_by(TeamRole.sort_order.asc())
        .limit(limit)
    )
    roles = list(result.scalars().all())
    assert len(roles) >= 1
    return [str(r.id) for r in roles]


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


# ---------------------------------------------------------------------------
# Тесты
# ---------------------------------------------------------------------------


async def test_member_updates_own_roles(client: AsyncClient, db_session: AsyncSession) -> None:
    """Участник может указать свои функции."""
    owner_headers = auth_headers(await login(client, "owner_mr_self"))
    team_id = await create_team(client, owner_headers, "Self roles team")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_mr_self")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_self"
    )
    role_ids = await _team_role_ids(db_session, team_id=team_id, limit=2)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}",
        json={
            "roles": [
                {
                    "team_role_id": role_ids[0],
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                },
                {
                    "team_role_id": role_ids[1],
                    "kind": "secondary",
                    "can_substitute": False,
                    "is_available": True,
                },
            ]
        },
        headers=member_headers,
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert len(data["roles"]) == 2
    primary_roles = [r for r in data["roles"] if r["kind"] == "primary"]
    assert len(primary_roles) == 1
    assert primary_roles[0]["team_role_id"] == role_ids[0]


async def test_member_cannot_edit_other_member(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Обычный участник не может править функции другого."""
    owner_headers = auth_headers(await login(client, "owner_mr_other"))
    team_id = await create_team(client, owner_headers, "Other edit team")
    member_a = await _invite_member(client, owner_headers, team_id, "member_mr_a")
    await _invite_member(client, owner_headers, team_id, "member_mr_b")
    member_b_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_b"
    )
    role_ids = await _team_role_ids(db_session, team_id=team_id, limit=1)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_b_id}",
        json={
            "roles": [
                {
                    "team_role_id": role_ids[0],
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                }
            ]
        },
        headers=member_a,
    )
    assert resp.status_code == 403


async def test_leader_updates_member_roles(client: AsyncClient, db_session: AsyncSession) -> None:
    """Лидер может править функции обычного участника."""
    owner_headers = auth_headers(await login(client, "owner_mr_leader"))
    team_id = await create_team(client, owner_headers, "Leader edit team")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_mr_leader")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_leader"
    )
    await _set_access_level(db_session, membership_id=member_id, access_level=AccessLevel.LEADER)
    # Новый лидер — второй пользователь; owner остаётся owner
    leader_headers = member_headers
    # Приглашаем ещё одного обычного участника
    regular_headers = await _invite_member(client, owner_headers, team_id, "member_mr_regular")
    regular_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_regular"
    )
    role_ids = await _team_role_ids(db_session, team_id=team_id, limit=1)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{regular_id}",
        json={
            "roles": [
                {
                    "team_role_id": role_ids[0],
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": False,
                }
            ]
        },
        headers=leader_headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["roles"][0]["is_available"] is False
    assert regular_headers  # использован для side-effect invite


async def test_leader_cannot_edit_owner_roles(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Лидер не может править функции владельца."""
    owner_headers = auth_headers(await login(client, "owner_mr_protect"))
    team_id = await create_team(client, owner_headers, "Protect owner team")
    leader_headers = await _invite_member(client, owner_headers, team_id, "leader_mr_protect")
    owner_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="owner_mr_protect"
    )
    leader_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="leader_mr_protect"
    )
    await _set_access_level(db_session, membership_id=leader_id, access_level=AccessLevel.LEADER)
    role_ids = await _team_role_ids(db_session, team_id=team_id, limit=1)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{owner_id}",
        json={
            "roles": [
                {
                    "team_role_id": role_ids[0],
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                }
            ]
        },
        headers=leader_headers,
    )
    assert resp.status_code == 403


async def test_invalid_team_role_returns_422(client: AsyncClient, db_session: AsyncSession) -> None:
    """Чужой team_role_id отклоняется."""
    owner_headers = auth_headers(await login(client, "owner_mr_invalid"))
    team_id = await create_team(client, owner_headers, "Invalid role team")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_mr_invalid")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_invalid"
    )

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}",
        json={
            "roles": [
                {
                    "team_role_id": str(uuid.uuid4()),
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                }
            ]
        },
        headers=member_headers,
    )
    assert resp.status_code == 422


async def test_member_roles_rejects_archived_team_role(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """PATCH с заархивированной team_role отклоняется; активные сохраняются."""
    owner_headers = auth_headers(await login(client, "owner_mr_archived"))
    team_id = await create_team(client, owner_headers, "Archived role team")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_mr_archived")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_archived"
    )
    role_ids = await _team_role_ids(db_session, team_id=team_id, limit=2)
    archived_id = role_ids[0]
    active_id = role_ids[1]

    archive = await client.delete(
        f"/api/v1/teams/{team_id}/roles/{archived_id}",
        headers=owner_headers,
    )
    assert archive.status_code == 204, archive.text

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}",
        json={
            "roles": [
                {
                    "team_role_id": archived_id,
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                }
            ]
        },
        headers=member_headers,
    )
    assert resp.status_code == 422, resp.text

    ok = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}",
        json={
            "roles": [
                {
                    "team_role_id": active_id,
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                }
            ]
        },
        headers=member_headers,
    )
    assert ok.status_code == 200, ok.text
    assert len(ok.json()["roles"]) == 1
    assert ok.json()["roles"][0]["team_role_id"] == active_id


async def test_member_roles_reject_two_primary(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Две основные функции в одном PATCH отклоняются."""
    owner_headers = auth_headers(await login(client, "owner_mr_two_primary"))
    team_id = await create_team(client, owner_headers, "Two primary team")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_mr_two_primary")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_two_primary"
    )
    role_ids = await _team_role_ids(db_session, team_id=team_id, limit=2)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}",
        json={
            "roles": [
                {
                    "team_role_id": role_ids[0],
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                },
                {
                    "team_role_id": role_ids[1],
                    "kind": "primary",
                    "can_substitute": False,
                    "is_available": True,
                },
            ]
        },
        headers=member_headers,
    )
    assert resp.status_code == 422


async def test_member_roles_normalize_missing_primary(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Если primary не указана, первая функция становится основной."""
    owner_headers = auth_headers(await login(client, "owner_mr_norm_primary"))
    team_id = await create_team(client, owner_headers, "Normalize primary team")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_mr_norm_primary")
    member_id = await _membership_id_for_user(
        db_session, team_id=team_id, telegram_id="member_mr_norm_primary"
    )
    role_ids = await _team_role_ids(db_session, team_id=team_id, limit=2)

    resp = await client.patch(
        f"/api/v1/teams/{team_id}/members/{member_id}",
        json={
            "roles": [
                {
                    "team_role_id": role_ids[0],
                    "kind": "secondary",
                    "can_substitute": False,
                    "is_available": True,
                },
                {
                    "team_role_id": role_ids[1],
                    "kind": "secondary",
                    "can_substitute": False,
                    "is_available": True,
                },
            ]
        },
        headers=member_headers,
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    primary_roles = [r for r in data["roles"] if r["kind"] == "primary"]
    assert len(primary_roles) == 1
    assert primary_roles[0]["team_role_id"] == role_ids[0]
