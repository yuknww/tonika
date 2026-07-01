"""Демо-окружение: построители демо-данных и их очистка.

Используется и seed-скриптом (`app.scripts.seed`, dev), и рантайм-эндпоинтом
`/auth/demo-login` (прод, если включён `DEMO_ENABLED`). Держим построители здесь,
а не в `app/scripts/`, чтобы приложение не импортировало код из скриптов.
"""

from app.demo.cleanup import cleanup_expired
from app.demo.environment import create_demo_environment

__all__ = ["cleanup_expired", "create_demo_environment"]
