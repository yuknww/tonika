"""ORM-модели. Импорт здесь нужен, чтобы Alembic видел все таблицы.

Этап 0 — идентичность и доступ; Этап 1 — события, песни, сет-листы.
Остальные группы (материалы, уведомления) добавляются на следующих этапах
согласно `docs/architecture/data-model.md`.
"""

from app.models.event import (
    Event,
    EventAssignment,
    EventAssignmentRole,
    EventRoleRequirement,
    EventSeries,
)
from app.models.file import File
from app.models.invite import Invite
from app.models.material import MaterialProgress, SongMaterial
from app.models.membership import Membership, MembershipRole
from app.models.notification import (
    NotificationChannel,
    NotificationLog,
    NotificationPreference,
)
from app.models.prepare import (
    EventSongPrepStatus,
    MembershipSongPrefs,
    MembershipSongSectionNote,
)
from app.models.setlist import Setlist, SetlistItem
from app.models.song import Song, SongSource, SongVersion
from app.models.team import Team, TeamRole, TeamUsage
from app.models.user import AuthIdentity, Subscription, User

__all__ = [
    "AuthIdentity",
    "Event",
    "EventAssignment",
    "EventAssignmentRole",
    "EventRoleRequirement",
    "EventSeries",
    "EventSongPrepStatus",
    "File",
    "Invite",
    "MaterialProgress",
    "Membership",
    "MembershipRole",
    "MembershipSongPrefs",
    "MembershipSongSectionNote",
    "NotificationChannel",
    "NotificationLog",
    "NotificationPreference",
    "Setlist",
    "SetlistItem",
    "Song",
    "SongMaterial",
    "SongSource",
    "SongVersion",
    "Subscription",
    "Team",
    "TeamRole",
    "TeamUsage",
    "User",
]
