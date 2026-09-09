"""FastAPI-зависимости: сессия БД, текущий пользователь, проверка прав, провайдеры сервисов.

Используется во всех роутерах как единая точка подключения инфраструктуры.
Права проверяются через require_access / require_permission — не хардкодятся в эндпоинтах.
"""

from __future__ import annotations

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin import is_platform_admin_identifier
from app.core.errors import PermissionDeniedError, UnauthorizedError
from app.core.permissions import has_min_access, has_permission
from app.core.security import ACCESS, decode_token
from app.db.redis import get_redis
from app.db.session import get_db
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.models.user import User
from app.realtime.publisher import RealtimePublisher
from app.repositories import me_repo, membership_repo, user_repo
from app.services import billing_service
from app.services.admin_service import AdminService
from app.services.assignment_service import AssignmentService
from app.services.auth_service import AuthService
from app.services.event_composition_service import EventCompositionService
from app.services.event_service import EventService
from app.services.file_service import FileService
from app.services.invite_service import InviteService
from app.services.live_service import LiveService
from app.services.material_service import MaterialService
from app.services.me_service import MeService
from app.services.member_access_service import MemberAccessService
from app.services.notification_service import NotificationService
from app.services.notification_settings_service import NotificationSettingsService
from app.services.prepare_service import PrepareService
from app.services.setlist_service import SetlistService
from app.services.song_import.service import SongImportService
from app.services.song_prefs_service import SongPrefsService
from app.services.song_service import SongService
from app.services.team_member_service import TeamMemberService
from app.services.team_service import TeamService

# ---------------------------------------------------------------------------
# Базовые зависимости инфраструктуры
# ---------------------------------------------------------------------------

DbSession = Annotated[AsyncSession, Depends(get_db)]
RedisDep = Annotated[Redis, Depends(get_redis)]

_bearer = HTTPBearer(auto_error=False)


# ---------------------------------------------------------------------------
# Текущий пользователь
# ---------------------------------------------------------------------------


async def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    """Извлекает и валидирует пользователя из Bearer access-токена."""
    if credentials is None:
        raise UnauthorizedError("Требуется авторизация")

    payload = decode_token(credentials.credentials, expected_type=ACCESS)

    user = await user_repo.get_by_id(db, user_id=payload.user_id)
    if user is None:
        raise UnauthorizedError("Пользователь не найден")

    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


@dataclass(frozen=True)
class SseIdentity:
    """Кто открыл SSE-поток и какие команды ему транслировать."""

    user: User
    team_ids: frozenset[uuid.UUID]


async def get_sse_user(
    db: DbSession,
    request: Request,
    token: str | None = Query(default=None, description="Access JWT для EventSource"),
) -> SseIdentity:
    """Аутентификация SSE-потока: токен из query (EventSource не умеет заголовки) или Bearer."""
    auth_header = request.headers.get("Authorization")
    raw_token = token
    if raw_token is None and auth_header and auth_header.lower().startswith("bearer "):
        raw_token = auth_header[7:].strip()
    if not raw_token:
        raise UnauthorizedError("Требуется access-токен")

    payload = decode_token(raw_token, expected_type=ACCESS)
    user = await user_repo.get_by_id(db, user_id=payload.user_id)
    if user is None:
        raise UnauthorizedError("Пользователь не найден")

    memberships = await me_repo.list_active_memberships_with_team(db, user_id=user.id)
    return SseIdentity(user=user, team_ids=frozenset(m.team_id for m, _team in memberships))


SseUser = Annotated[SseIdentity, Depends(get_sse_user)]


# ---------------------------------------------------------------------------
# Платформенный админ (межкомандный доступ к /admin/*, см. core/admin.py)
# ---------------------------------------------------------------------------


async def require_platform_admin(db: DbSession, user: CurrentUser) -> User:
    """Требует, чтобы пользователь входил в список платформенных админов.

    Отдельное от `access_level` понятие: это доступ к межкомандному admin-инструменту,
    а не права внутри конкретной команды (см. docs/architecture/admin.md).
    """
    identity = await user_repo.get_telegram_identity(db, user_id=user.id)
    identifier = identity.identifier if identity is not None else None
    if not is_platform_admin_identifier(identifier):
        raise PermissionDeniedError("Нет доступа к панели администратора")
    return user


PlatformAdminUser = Annotated[User, Depends(require_platform_admin)]


# ---------------------------------------------------------------------------
# Проверка прав в команде
# ---------------------------------------------------------------------------


def require_access(minimum: AccessLevel) -> Callable[..., Awaitable[Membership]]:
    """Фабрика зависимости: проверяет минимальный уровень доступа в команде по team_id из пути.

    Дополнительно учитывает лимиты тарифа: участники сверх лимита (кроме владельца)
    теряют доступ, а лидеры сверх лимита модераторов понижаются до member.
    """

    async def dependency(team_id: uuid.UUID, db: DbSession, user: CurrentUser) -> Membership:
        membership = await membership_repo.get_by_user_team(db, user_id=user.id, team_id=team_id)
        if membership is None or not membership.is_active:
            raise PermissionDeniedError("Нет доступа к этой команде")

        effective = await _resolve_or_block(db, team_id=team_id, membership=membership)
        if not has_min_access(effective, minimum):
            raise PermissionDeniedError("Недостаточный уровень доступа")

        return membership

    return dependency


def require_permission(permission: str) -> Callable[..., Awaitable[Membership]]:
    """Фабрика зависимости: проверяет конкретное право (по матрице PERMISSIONS) в команде.

    Уровень доступа берётся фактический (`effective_access_level`) — с учётом лимита
    модераторов тарифа; заблокированные лимитом участники теряют доступ.
    """

    async def dependency(team_id: uuid.UUID, db: DbSession, user: CurrentUser) -> Membership:
        membership = await membership_repo.get_by_user_team(db, user_id=user.id, team_id=team_id)
        if membership is None or not membership.is_active:
            raise PermissionDeniedError("Нет доступа к этой команде")

        effective = await _resolve_or_block(db, team_id=team_id, membership=membership)
        if not has_permission(effective, permission):
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")

        return membership

    return dependency


async def _resolve_or_block(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    membership: Membership,
) -> AccessLevel:
    """Один проход по лимитам тарифа: блокирует лишних участников, возвращает уровень.

    Участники сверх лимита (кроме владельца) получают 403; лидеры сверх лимита
    модераторов понижаются до `member` (см. `billing_service`).
    """
    within, effective = await billing_service.resolve_membership_access(
        db, team_id=team_id, membership=membership
    )
    if not within:
        raise PermissionDeniedError(
            "Доступ к команде ограничен тарифом: участников больше, чем разрешено. "
            "Владелец может вернуться на старший тариф или уменьшить состав."
        )
    return effective


# ---------------------------------------------------------------------------
# Провайдеры сервисов
# ---------------------------------------------------------------------------


def get_auth_service(db: DbSession, redis: RedisDep) -> AuthService:
    """Создаёт экземпляр AuthService с сессией БД и Redis."""
    return AuthService(db, redis)


def get_team_service(db: DbSession) -> TeamService:
    """Создаёт экземпляр TeamService с сессией БД."""
    return TeamService(db)


def get_admin_service(db: DbSession) -> AdminService:
    """Создаёт экземпляр AdminService с сессией БД."""
    return AdminService(db)


def get_invite_service(db: DbSession, redis: RedisDep) -> InviteService:
    """Создаёт экземпляр InviteService с сессией БД и real-time."""
    return InviteService(db, RealtimePublisher(redis))


def get_event_service(db: DbSession, redis: RedisDep) -> EventService:
    """Создаёт экземпляр EventService с сессией БД, очередью уведомлений и real-time."""
    return EventService(db, NotificationService(redis), RealtimePublisher(redis))


def get_assignment_service(db: DbSession, redis: RedisDep) -> AssignmentService:
    """Создаёт экземпляр AssignmentService с сессией БД, очередью уведомлений и real-time."""
    return AssignmentService(db, NotificationService(redis), RealtimePublisher(redis))


def get_song_service(db: DbSession) -> SongService:
    """Создаёт экземпляр SongService с сессией БД."""
    return SongService(db)


def get_song_import_service(db: DbSession, redis: RedisDep) -> SongImportService:
    """Создаёт экземпляр SongImportService."""
    return SongImportService(db, redis)


def get_setlist_service(db: DbSession, redis: RedisDep) -> SetlistService:
    """Создаёт экземпляр SetlistService с сессией БД и real-time."""
    return SetlistService(db, RealtimePublisher(redis))


def get_material_service(db: DbSession) -> MaterialService:
    """Создаёт экземпляр MaterialService с сессией БД."""
    return MaterialService(db)


def get_file_service(db: DbSession) -> FileService:
    """Создаёт экземпляр FileService с сессией БД."""
    return FileService(db)


def get_live_service(db: DbSession) -> LiveService:
    """Создаёт экземпляр LiveService с сессией БД."""
    return LiveService(db)


def get_team_member_service(db: DbSession, redis: RedisDep) -> TeamMemberService:
    """Создаёт экземпляр TeamMemberService с сессией БД и real-time."""
    return TeamMemberService(db, RealtimePublisher(redis))


def get_event_composition_service(db: DbSession) -> EventCompositionService:
    """Создаёт экземпляр EventCompositionService с сессией БД."""
    return EventCompositionService(db)


def get_member_access_service(db: DbSession, redis: RedisDep) -> MemberAccessService:
    """Создаёт экземпляр MemberAccessService с сессией БД и Redis."""
    return MemberAccessService(db, redis, RealtimePublisher(redis))


def get_me_service(db: DbSession) -> MeService:
    """Создаёт экземпляр MeService с сессией БД."""
    return MeService(db)


def get_prepare_service(db: DbSession) -> PrepareService:
    """Создаёт экземпляр PrepareService с сессией БД."""
    return PrepareService(db)


def get_song_prefs_service(db: DbSession) -> SongPrefsService:
    """Создаёт экземпляр SongPrefsService с сессией БД."""
    return SongPrefsService(db)


def get_notification_service(redis: RedisDep) -> NotificationService:
    """Создаёт экземпляр NotificationService с клиентом Redis."""
    return NotificationService(redis)


def get_notification_settings_service(
    db: DbSession, redis: RedisDep
) -> NotificationSettingsService:
    """Создаёт экземпляр NotificationSettingsService (каналы команды, личные настройки)."""
    return NotificationSettingsService(db, redis)


def get_realtime_publisher(redis: RedisDep) -> RealtimePublisher:
    """Создаёт экземпляр RealtimePublisher с клиентом Redis."""
    return RealtimePublisher(redis)


AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]
TeamServiceDep = Annotated[TeamService, Depends(get_team_service)]
AdminServiceDep = Annotated[AdminService, Depends(get_admin_service)]
InviteServiceDep = Annotated[InviteService, Depends(get_invite_service)]
EventServiceDep = Annotated[EventService, Depends(get_event_service)]
AssignmentServiceDep = Annotated[AssignmentService, Depends(get_assignment_service)]
SongServiceDep = Annotated[SongService, Depends(get_song_service)]
SongImportServiceDep = Annotated[SongImportService, Depends(get_song_import_service)]
SetlistServiceDep = Annotated[SetlistService, Depends(get_setlist_service)]
MaterialServiceDep = Annotated[MaterialService, Depends(get_material_service)]
FileServiceDep = Annotated[FileService, Depends(get_file_service)]
LiveServiceDep = Annotated[LiveService, Depends(get_live_service)]
TeamMemberServiceDep = Annotated[TeamMemberService, Depends(get_team_member_service)]
EventCompositionServiceDep = Annotated[
    EventCompositionService, Depends(get_event_composition_service)
]
MemberAccessServiceDep = Annotated[MemberAccessService, Depends(get_member_access_service)]
MeServiceDep = Annotated[MeService, Depends(get_me_service)]
PrepareServiceDep = Annotated[PrepareService, Depends(get_prepare_service)]
SongPrefsServiceDep = Annotated[SongPrefsService, Depends(get_song_prefs_service)]
NotificationServiceDep = Annotated[NotificationService, Depends(get_notification_service)]
NotificationSettingsServiceDep = Annotated[
    NotificationSettingsService, Depends(get_notification_settings_service)
]
RealtimePublisherDep = Annotated[RealtimePublisher, Depends(get_realtime_publisher)]
