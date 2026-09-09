"""Realtime-события назначений: загрузка контекста из БД и публикация участнику и команде.

Единственное место, где realtime-слой сам ходит в репозитории: событию нужны название
служения, имя участника и его функции. Вызывается из сервисов и из бота.
"""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import EventAssignmentStatus
from app.realtime.builders import (
    assignment_created_event,
    assignment_status_changed_event,
    assignment_withdrawn_event,
)
from app.realtime.publisher import RealtimePublisher
from app.repositories import event_repo, membership_repo, team_repo

logger = logging.getLogger(__name__)

_STATUS_LABEL = {
    EventAssignmentStatus.CONFIRMED: "Буду",
    EventAssignmentStatus.DECLINED: "Не могу",
    EventAssignmentStatus.MAYBE: "Под вопросом",
    EventAssignmentStatus.PENDING: "Ожидает ответа",
}


async def _role_names_for_assignment(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    assignment_id: uuid.UUID,
) -> list[str]:
    roles = await event_repo.list_assignment_roles(db, assignment_ids=[assignment_id])
    if not roles:
        return []
    team_roles = await team_repo.list_roles(db, team_id=team_id, include_archived=True)
    name_by_id = {r.id: r.name for r in team_roles}
    return [name_by_id.get(r.team_role_id, "—") for r in roles]


async def publish_assignment_created(
    db: AsyncSession,
    publisher: RealtimePublisher,
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    assignment_id: uuid.UUID,
) -> None:
    """Real-time: новое назначение → участнику."""
    assignment = await event_repo.get_assignment_by_id(db, assignment_id=assignment_id)
    if assignment is None:
        return
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=event_id)
    if event is None:
        return
    row = await membership_repo.get_member_with_user(db, membership_id=assignment.membership_id)
    if row is None:
        return
    _membership, user = row

    event_data = assignment_created_event(
        team_id=team_id,
        event_id=event_id,
        assignment_id=assignment_id,
        event_title=event.title,
        assignee_user_id=user.id,
    )
    await publisher.publish_to_user(user.id, event_data)


async def publish_assignment_status_changed(
    db: AsyncSession,
    publisher: RealtimePublisher,
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    assignment_id: uuid.UUID,
    withdrawn: bool,
    actor_user_id: uuid.UUID | None = None,
) -> None:
    """Real-time: смена статуса → участнику и лидерам команды."""
    assignment = await event_repo.get_assignment_by_id(db, assignment_id=assignment_id)
    if assignment is None:
        return
    event = await event_repo.get_by_id(db, team_id=team_id, event_id=event_id)
    if event is None:
        return
    row = await membership_repo.get_member_with_user(db, membership_id=assignment.membership_id)
    if row is None:
        return
    _membership, user = row

    role_names = await _role_names_for_assignment(db, team_id=team_id, assignment_id=assignment_id)
    status_label = _STATUS_LABEL.get(
        EventAssignmentStatus(assignment.status),
        assignment.status,
    )

    status_event = assignment_status_changed_event(
        team_id=team_id,
        event_id=event_id,
        assignment_id=assignment_id,
        status=status_label,
        event_title=event.title,
        member_name=user.display_name,
        role_names=role_names,
        assignee_user_id=user.id,
        actor_user_id=actor_user_id,
    )

    await publisher.publish_to_user(user.id, status_event)
    await publisher.publish_to_team(
        team_id,
        status_event,
        exclude_user_id=user.id,
    )

    if withdrawn:
        withdrawn_event = assignment_withdrawn_event(
            team_id=team_id,
            event_id=event_id,
            assignment_id=assignment_id,
            event_title=event.title,
            member_name=user.display_name,
            role_names=role_names,
            assignee_user_id=user.id,
            actor_user_id=actor_user_id,
        )
        await publisher.publish_to_team(
            team_id,
            withdrawn_event,
            exclude_user_id=user.id,
        )
