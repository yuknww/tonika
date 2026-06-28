"""Типы real-time событий для in-app push (SSE)."""

from enum import StrEnum


class RealtimeEventType(StrEnum):
    """События, которые клиент может получить по SSE."""

    ASSIGNMENT_CREATED = "assignment.created"
    ASSIGNMENT_STATUS_CHANGED = "assignment.status_changed"
    ASSIGNMENT_WITHDRAWN = "assignment.withdrawn"
    MEMBERSHIP_ACCESS_CHANGED = "membership.access_changed"
    MEMBERSHIP_ROLES_CHANGED = "membership.roles_changed"
    MEMBERSHIP_JOINED = "membership.joined"
    MEMBERSHIP_REMOVED = "membership.removed"
    EVENT_UPDATED = "event.updated"
    EVENT_CANCELLED = "event.cancelled"
    SETLIST_PUBLISHED = "setlist.published"
    OWNERSHIP_TRANSFERRED = "ownership.transferred"
