"""Фабрики real-time событий: доменные аргументы → `RealtimeEvent` с заголовком, текстом и ссылкой.

Здесь живёт весь пользовательский текст SSE-уведомлений (RU) и deep-link'и фронта.
Никакого I/O: контекст (имена, роли) загружает вызывающий сервис.
Типы событий — `RealtimeEventType`, описание — docs/architecture/notifications.md.
"""

from __future__ import annotations

import uuid

from app.realtime.events import RealtimeEvent
from app.realtime.types import RealtimeEventType


def assignment_created_event(
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    assignment_id: uuid.UUID,
    event_title: str,
    assignee_user_id: uuid.UUID,
) -> RealtimeEvent:
    """«Новое назначение» — участнику, которого назначили на служение."""
    return RealtimeEvent(
        type=RealtimeEventType.ASSIGNMENT_CREATED,
        team_id=team_id,
        title="Новое назначение",
        message=event_title,
        href=f"/t/{team_id}/events/{event_id}?confirm=maybe",
        payload={
            "assignment_id": str(assignment_id),
            "event_id": str(event_id),
            "user_id": str(assignee_user_id),
        },
    )


def assignment_status_changed_event(
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    assignment_id: uuid.UUID,
    status: str,
    event_title: str,
    member_name: str,
    role_names: list[str],
    assignee_user_id: uuid.UUID,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Ответ по участию» — участник сменил статус; видят лидеры и команда."""
    roles = ", ".join(role_names) if role_names else ""
    return RealtimeEvent(
        type=RealtimeEventType.ASSIGNMENT_STATUS_CHANGED,
        team_id=team_id,
        title="Ответ по участию",
        message=f"{member_name}: {status}{f' · {roles}' if roles else ''} · {event_title}",
        href=f"/t/{team_id}/events/{event_id}/assign",
        payload={
            "assignment_id": str(assignment_id),
            "event_id": str(event_id),
            "status": status,
            "user_id": str(assignee_user_id),
            "member_name": member_name,
            "role_names": role_names,
        },
        actor_user_id=actor_user_id,
    )


def assignment_withdrawn_event(
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    assignment_id: uuid.UUID,
    event_title: str,
    member_name: str,
    role_names: list[str],
    assignee_user_id: uuid.UUID,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Участник отказался» — отказ после подтверждения, лидеру нужна замена."""
    roles = ", ".join(role_names) if role_names else ""
    return RealtimeEvent(
        type=RealtimeEventType.ASSIGNMENT_WITHDRAWN,
        team_id=team_id,
        title="Участник отказался",
        message=f"{member_name}{f' · {roles}' if roles else ''} · {event_title}",
        href=f"/t/{team_id}/events/{event_id}/assign",
        payload={
            "assignment_id": str(assignment_id),
            "event_id": str(event_id),
            "user_id": str(assignee_user_id),
            "member_name": member_name,
            "role_names": role_names,
        },
        actor_user_id=actor_user_id,
    )


def membership_access_changed_event(
    *,
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    user_id: uuid.UUID,
    team_name: str,
    new_level: str,
    old_level: str,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Обновлён уровень доступа» — участнику сменили `access_level`."""
    return RealtimeEvent(
        type=RealtimeEventType.MEMBERSHIP_ACCESS_CHANGED,
        team_id=team_id,
        title="Обновлён уровень доступа",
        message=f"{team_name} · {new_level}",
        href=f"/t/{team_id}/team",
        payload={
            "membership_id": str(membership_id),
            "user_id": str(user_id),
            "team_name": team_name,
            "new_level": new_level,
            "old_level": old_level,
        },
        actor_user_id=actor_user_id,
    )


def membership_roles_changed_event(
    *,
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    user_id: uuid.UUID,
    team_name: str,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Обновлены роли» — участнику изменили набор `team_role`."""
    return RealtimeEvent(
        type=RealtimeEventType.MEMBERSHIP_ROLES_CHANGED,
        team_id=team_id,
        title="Обновлены роли",
        message=team_name,
        href=f"/t/{team_id}/team",
        payload={
            "membership_id": str(membership_id),
            "user_id": str(user_id),
        },
        actor_user_id=actor_user_id,
    )


def membership_joined_event(
    *,
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    user_id: uuid.UUID,
    member_name: str,
    team_name: str,
) -> RealtimeEvent:
    """«Новый участник» — принято приглашение.

    Не только тост: по `payload.user_id` SSE-подписчик добавляет команду в живой
    снимок подключений пользователя (`realtime/subscriber.py`).
    """
    return RealtimeEvent(
        type=RealtimeEventType.MEMBERSHIP_JOINED,
        team_id=team_id,
        title="Новый участник",
        message=f"{member_name} · {team_name}",
        href=f"/t/{team_id}/team",
        payload={
            "membership_id": str(membership_id),
            "user_id": str(user_id),
            "member_name": member_name,
        },
    )


def membership_removed_event(
    *,
    team_id: uuid.UUID,
    membership_id: uuid.UUID,
    user_id: uuid.UUID,
    member_name: str,
    team_name: str,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Участник покинул команду» — членство удалено лидером или самим участником."""
    return RealtimeEvent(
        type=RealtimeEventType.MEMBERSHIP_REMOVED,
        team_id=team_id,
        title="Участник покинул команду",
        message=f"{member_name} · {team_name}",
        href=f"/t/{team_id}/team",
        payload={
            "membership_id": str(membership_id),
            "user_id": str(user_id),
            "member_name": member_name,
        },
        actor_user_id=actor_user_id,
    )


def event_updated_event(
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    event_title: str,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Служение обновлено» — изменены дата, место или описание."""
    return RealtimeEvent(
        type=RealtimeEventType.EVENT_UPDATED,
        team_id=team_id,
        title="Служение обновлено",
        message=event_title,
        href=f"/t/{team_id}/events/{event_id}",
        payload={"event_id": str(event_id)},
        actor_user_id=actor_user_id,
    )


def event_cancelled_event(
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    event_title: str,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Служение отменено» — событие удалено, назначения аннулированы."""
    return RealtimeEvent(
        type=RealtimeEventType.EVENT_CANCELLED,
        team_id=team_id,
        title="Служение отменено",
        message=event_title,
        href=f"/t/{team_id}/services",
        payload={"event_id": str(event_id)},
        actor_user_id=actor_user_id,
    )


def setlist_published_event(
    *,
    team_id: uuid.UUID,
    event_id: uuid.UUID,
    event_title: str,
    actor_user_id: uuid.UUID | None = None,
) -> RealtimeEvent:
    """«Опубликован сет-лист» — участники могут начинать подготовку."""
    return RealtimeEvent(
        type=RealtimeEventType.SETLIST_PUBLISHED,
        team_id=team_id,
        title="Опубликован сет-лист",
        message=event_title,
        href=f"/t/{team_id}/events/{event_id}",
        payload={"event_id": str(event_id)},
        actor_user_id=actor_user_id,
    )


def ownership_transferred_event(
    *,
    team_id: uuid.UUID,
    team_name: str,
    new_owner_user_id: uuid.UUID,
    former_owner_user_id: uuid.UUID,
) -> RealtimeEvent:
    """«Передано владение» — новому и бывшему владельцу, а также команде."""
    return RealtimeEvent(
        type=RealtimeEventType.OWNERSHIP_TRANSFERRED,
        team_id=team_id,
        title="Передано владение",
        message=team_name,
        href=f"/t/{team_id}/team",
        payload={
            "new_owner_user_id": str(new_owner_user_id),
            "former_owner_user_id": str(former_owner_user_id),
        },
    )
