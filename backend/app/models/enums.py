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
