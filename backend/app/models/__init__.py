"""ORM-модели. Импорт здесь нужен, чтобы Alembic видел все таблицы.

В скелете заведены модели Этапа 0 (идентичность и доступ). Остальные группы
(события, песни, сет-листы, уведомления) добавляются на следующих этапах
согласно `docs/architecture/data-model.md`.
"""

from app.models.invite import Invite
from app.models.membership import Membership, MembershipRole
from app.models.team import Team, TeamRole, TeamUsage
from app.models.user import AuthIdentity, Subscription, User

__all__ = [
    "AuthIdentity",
    "Invite",
    "Membership",
    "MembershipRole",
    "Subscription",
    "Team",
    "TeamRole",
    "TeamUsage",
    "User",
]
