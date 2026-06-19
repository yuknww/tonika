"""Корневой роутер API: собирает роутеры всех модулей.

По мере роста сюда подключаются модули доменов (auth, teams, events, songs…).
"""

from fastapi import APIRouter

from app.api.routes import health

api_router = APIRouter()
api_router.include_router(health.router)
