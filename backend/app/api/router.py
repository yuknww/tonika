"""Корневой роутер API: собирает роутеры всех модулей.

По мере роста сюда подключаются модули доменов (auth, teams, events, songs…).
"""

from fastapi import APIRouter

from app.api.routes import auth, health, invites, teams

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(teams.router)
api_router.include_router(invites.router)
