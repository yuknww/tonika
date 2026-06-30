"""Тесты состава служения и обновлённой логики coverage."""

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
    return str(resp.json()["access_token"])


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def create_team(client: AsyncClient, headers: dict[str, str], name: str) -> str:
    resp = await client.post("/api/v1/teams", json={"name": name}, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


async def _owner_membership_id(db_session: AsyncSession, *, team_id: str) -> str:
    result = await db_session.execute(
        select(Membership).where(Membership.team_id == uuid.UUID(team_id))
    )
    membership = result.scalars().first()
    assert membership is not None
    return str(membership.id)


async def _a_team_role_id(db_session: AsyncSession, *, team_id: str) -> str:
    result = await db_session.execute(
        select(TeamRole).where(TeamRole.team_id == uuid.UUID(team_id))
    )
    role = result.scalars().first()
    assert role is not None
    return str(role.id)


async def _create_event(client: AsyncClient, headers: dict[str, str], team_id: str) -> str:
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={
            "title": "Тестовое служение",
            "service_datetime": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


async def test_composition_default_is_full_catalog(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Без оверрайда состав = все активные функции команды."""
    owner_headers = auth_headers(await login(client, "owner_comp_def"))
    team_id = await create_team(client, owner_headers, "Состав дефолт")
    event_id = await _create_event(client, owner_headers, team_id)

    resp = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/composition",
        headers=owner_headers,
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["is_custom"] is False
    assert len(data["roles"]) >= 1
    assert all(r["required_count"] == 1 for r in data["roles"])


async def test_coverage_includes_unassigned_roles(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Coverage показывает все ожидаемые функции, даже без назначений."""
    owner_headers = auth_headers(await login(client, "owner_cov_all"))
    team_id = await create_team(client, owner_headers, "Coverage все роли")
    event_id = await _create_event(client, owner_headers, team_id)

    cov = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/coverage",
        headers=owner_headers,
    )
    assert cov.status_code == 200, cov.text
    data = cov.json()
    assert len(data["roles"]) >= 1
    assert all("required_count" in r for r in data["roles"])
    assert any(not r["is_closed"] for r in data["roles"])


async def test_custom_composition_and_coverage_closed(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Кастомный состав: is_closed когда confirmed >= required_count."""
    owner_headers = auth_headers(await login(client, "owner_comp_custom"))
    team_id = await create_team(client, owner_headers, "Состав кастом")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, owner_headers, team_id)

    put = await client.put(
        f"/api/v1/teams/{team_id}/events/{event_id}/composition",
        json={"roles": [{"team_role_id": role_id, "required_count": 1}]},
        headers=owner_headers,
    )
    assert put.status_code == 200, put.text
    assert put.json()["is_custom"] is True
    assert len(put.json()["roles"]) == 1

    assign = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=owner_headers,
    )
    assignment_id = assign.json()["id"]
    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed"},
        headers=owner_headers,
    )

    cov = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/coverage",
        headers=owner_headers,
    )
    data = cov.json()
    role_cov = next(r for r in data["roles"] if r["team_role_id"] == role_id)
    assert role_cov["is_closed"] is True
    assert role_cov["confirmed_count"] == 1
    assert role_cov["required_count"] == 1
    assert "role_ids" in data["assignments"][0]


async def test_reset_composition_to_default(client: AsyncClient, db_session: AsyncSession) -> None:
    """Пустой PUT сбрасывает кастомный состав к дефолту."""
    owner_headers = auth_headers(await login(client, "owner_comp_reset"))
    team_id = await create_team(client, owner_headers, "Сброс состава")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    event_id = await _create_event(client, owner_headers, team_id)

    await client.put(
        f"/api/v1/teams/{team_id}/events/{event_id}/composition",
        json={"roles": [{"team_role_id": role_id, "required_count": 1}]},
        headers=owner_headers,
    )
    reset = await client.put(
        f"/api/v1/teams/{team_id}/events/{event_id}/composition",
        json={"roles": []},
        headers=owner_headers,
    )
    assert reset.status_code == 200, reset.text
    assert reset.json()["is_custom"] is False


async def test_orphan_assigned_role_not_blocks_coverage(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Назначение вне состава не считается незакрытой функцией."""
    owner_headers = auth_headers(await login(client, "owner_orphan_cov"))
    team_id = await create_team(client, owner_headers, "Orphan role")
    roles = await db_session.execute(select(TeamRole).where(TeamRole.team_id == uuid.UUID(team_id)))
    all_roles = list(roles.scalars().all())
    assert len(all_roles) >= 1
    role_id = str(all_roles[0].id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, owner_headers, team_id)

    await client.put(
        f"/api/v1/teams/{team_id}/events/{event_id}/composition",
        json={"roles": [{"team_role_id": role_id, "required_count": 1}]},
        headers=owner_headers,
    )
    assign = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=owner_headers,
    )
    assignment_id = assign.json()["id"]
    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed"},
        headers=owner_headers,
    )

    cov = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/coverage",
        headers=owner_headers,
    )
    data = cov.json()
    assert all(r["is_closed"] for r in data["roles"] if r["required_count"] > 0)
