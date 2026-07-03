"""Строковые enum-значения домена.

Значения совпадают со списками в CHECK-ограничениях (см. data-model.md).
Храним как строки в БД (`VARCHAR` + CHECK), а не native PG enum.
"""

from enum import StrEnum


class AccessLevel(StrEnum):
    """Уровень доступа участника в команде (`access_level`)."""

    OWNER = "owner"
    LEADER = "leader"
    SONG_EDITOR = "song_editor"
    MEMBER = "member"
    GUEST = "guest"


class MembershipRoleKind(StrEnum):
    """Тип функции участника: основная или дополнительная."""

    PRIMARY = "primary"
    SECONDARY = "secondary"


class AuthProvider(StrEnum):
    """Провайдер входа. В MVP используется только `telegram`."""

    TELEGRAM = "telegram"
    EMAIL = "email"


class EventType(StrEnum):
    """Тип события (`event.type`).

    `service` — служение; `rehearsal` — репетиция, отдельное событие,
    привязанное к служению через `service_event_id`.
    """

    SERVICE = "service"
    REHEARSAL = "rehearsal"


class EventAssignmentStatus(StrEnum):
    """Статус участия человека в событии (`event_assignment.status`)."""

    PENDING = "pending"
    CONFIRMED = "confirmed"
    DECLINED = "declined"
    MAYBE = "maybe"


class SongSourceType(StrEnum):
    """Тип источника/оригинала песни (`song_source.type`)."""

    YOUTUBE = "youtube"
    SPOTIFY = "spotify"
    APPLE_MUSIC = "apple_music"
    OTHER = "other"


class SongMaterialKind(StrEnum):
    """Тип материала/разбора по песне (`song_material.kind`)."""

    YOUTUBE = "youtube"
    PDF = "pdf"
    AUDIO = "audio"
    VIDEO = "video"
    NOTE = "note"
    CLOUD_LINK = "cloud_link"
    PROPRESENTER = "propresenter"


class MaterialProgressStatus(StrEnum):
    """Статус прогресса участника по материалу (`material_progress.status`)."""

    NOT_OPENED = "not_opened"
    OPENED = "opened"
    VIEWED = "viewed"
    DONE = "done"


class NotificationChannelType(StrEnum):
    """Тип канала команды (`notification_channel.type`)."""

    TELEGRAM_CHAT = "telegram_chat"
    EMAIL = "email"


class NotificationKind(StrEnum):
    """Тип уведомления (см. docs/architecture/notifications.md)."""

    ASSIGNMENT_CREATED = "assignment_created"
    ASSIGNMENT_STATUS_SYNC = "assignment_status_sync"
    ASSIGNMENT_WITHDRAWN = "assignment_withdrawn"
    UNCONFIRMED_REMINDER = "unconfirmed_reminder"
    DAY_BEFORE = "day_before"
    REHEARSAL_2H = "rehearsal_2h"
    REVIEW_MATERIALS = "review_materials"
    SETLIST_PUBLISHED = "setlist_published"
    EVENT_CREATED = "event_created"
    EVENT_CANCELLED = "event_cancelled"
    ACCESS_LEVEL_CHANGED = "access_level_changed"
    OWNERSHIP_TRANSFERRED = "ownership_transferred"
    GROUP_DAY_BEFORE = "group_day_before"
    GROUP_REHEARSAL_2H = "group_rehearsal_2h"


class NotificationPreferenceKind(StrEnum):
    """Типы уведомлений, которыми участник управляет в настройках.

    Подмножество `NotificationKind` — те, что можно отключать персонально
    (см. data-model.md: notification_preferences.kind).
    """

    UNCONFIRMED_REMINDER = "unconfirmed_reminder"
    DAY_BEFORE = "day_before"
    REHEARSAL_2H = "rehearsal_2h"
    REVIEW_MATERIALS = "review_materials"


class SubscriptionPlan(StrEnum):
    """Тарифный план владельца аккаунта."""

    FREE = "free"
    TEAM = "team"
    PRO = "pro"


class SubscriptionStatus(StrEnum):
    """Статус подписки."""

    ACTIVE = "active"
    PAST_DUE = "past_due"
    CANCELED = "canceled"


class PrepViewPreset(StrEnum):
    """Пресет отображения текста песни при подготовке (`membership_song_prefs`)."""

    FULL = "full"
    LYRICS = "lyrics"
    CHORDS = "chords"
    STRUCTURE = "structure"


class SongPrepStatus(StrEnum):
    """Статус подготовки песни к конкретному служению (`event_song_prep_status`)."""

    READY = "ready"
    IN_PROGRESS = "in_progress"
    NOT_STARTED = "not_started"
