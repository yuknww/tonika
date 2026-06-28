"""Тесты RealtimePublisher."""

from __future__ import annotations

import uuid

import pytest

from app.realtime.builders import assignment_created_event
from app.realtime.publisher import RealtimePublisher


@pytest.mark.asyncio
async def test_publish_to_user_writes_bus_message(redis_fake) -> None:
    publisher = RealtimePublisher(redis_fake)
    team_id = uuid.uuid4()
    user_id = uuid.uuid4()
    event_id = uuid.uuid4()
    assignment_id = uuid.uuid4()

    event = assignment_created_event(
        team_id=team_id,
        event_id=event_id,
        assignment_id=assignment_id,
        event_title="Воскресное служение",
        assignee_user_id=user_id,
    )
    await publisher.publish_to_user(user_id, event)

    messages = redis_fake._pubsub_queues.get("realtime:bus", [])
    assert len(messages) == 1
    assert str(user_id) in messages[0]
    assert "assignment.created" in messages[0]
