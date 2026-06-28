"""Тесты ConnectionManager."""

from __future__ import annotations

import asyncio
import uuid

import pytest

from app.realtime.connections import ConnectionManager


@pytest.mark.asyncio
async def test_send_to_user_delivers_to_queue() -> None:
    manager = ConnectionManager()
    user_id = uuid.uuid4()
    queue = manager.connect(user_id=user_id, team_ids=set())

    await manager.send_to_user(user_id, '{"type":"test"}')
    message = await asyncio.wait_for(queue.get(), timeout=1)

    assert message == '{"type":"test"}'
    manager.disconnect(queue)


@pytest.mark.asyncio
async def test_send_to_team_excludes_user() -> None:
    manager = ConnectionManager()
    team_id = uuid.uuid4()
    leader_id = uuid.uuid4()
    member_id = uuid.uuid4()

    leader_queue = manager.connect(user_id=leader_id, team_ids={team_id})
    member_queue = manager.connect(user_id=member_id, team_ids={team_id})

    await manager.send_to_team(team_id, '{"type":"team"}', exclude_user_id=member_id)

    leader_msg = await asyncio.wait_for(leader_queue.get(), timeout=1)
    assert leader_msg == '{"type":"team"}'

    with pytest.raises(asyncio.TimeoutError):
        await asyncio.wait_for(member_queue.get(), timeout=0.05)

    manager.disconnect(leader_queue)
    manager.disconnect(member_queue)


@pytest.mark.asyncio
async def test_remove_team_for_user_stops_team_delivery() -> None:
    manager = ConnectionManager()
    team_id = uuid.uuid4()
    user_id = uuid.uuid4()
    queue = manager.connect(user_id=user_id, team_ids={team_id})

    manager.remove_team_for_user(user_id, team_id)
    await manager.send_to_team(team_id, '{"type":"team"}')

    with pytest.raises(asyncio.TimeoutError):
        await asyncio.wait_for(queue.get(), timeout=0.05)

    manager.disconnect(queue)


@pytest.mark.asyncio
async def test_add_team_for_user_enables_team_delivery() -> None:
    manager = ConnectionManager()
    team_id = uuid.uuid4()
    user_id = uuid.uuid4()
    queue = manager.connect(user_id=user_id, team_ids=set())

    manager.add_team_for_user(user_id, team_id)
    await manager.send_to_team(team_id, '{"type":"team"}')

    message = await asyncio.wait_for(queue.get(), timeout=1)
    assert message == '{"type":"team"}'

    manager.disconnect(queue)
