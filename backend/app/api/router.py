"""Корневой роутер API: собирает роутеры всех модулей.

По мере роста сюда подключаются модули доменов (auth, teams, events, songs…).
"""

from fastapi import APIRouter

from app.api.routes import (
    admin,
    auth,
    event_composition,
    events,
    files,
    health,
    invites,
    live,
    materials,
    me,
    members,
    notifications,
    prepare,
    public,
    realtime,
    setlists,
    songs,
    teams,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(teams.router)
api_router.include_router(invites.router)
api_router.include_router(events.router)
api_router.include_router(songs.router)
api_router.include_router(public.router)
api_router.include_router(setlists.router)
api_router.include_router(materials.router)
api_router.include_router(files.router)
api_router.include_router(live.router)
api_router.include_router(members.router)
api_router.include_router(event_composition.router)
api_router.include_router(me.router)
api_router.include_router(realtime.router)
api_router.include_router(notifications.router)
api_router.include_router(prepare.router)
api_router.include_router(admin.router)
