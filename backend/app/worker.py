"""Воркер уведомлений: Telegram-бот (long-polling) + очередь + планировщик.

Запуск: `python -m app.worker`. Один asyncio-loop обслуживает три задачи:
1. long-polling бота (inline-подтверждения, /start, /link);
2. потребитель Redis-очереди немедленных уведомлений;
3. периодический планировщик напоминаний (APScheduler).
"""

from __future__ import annotations

import asyncio
import logging

import redis.asyncio as aioredis
from aiogram import Bot, Dispatcher
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.bot.handlers import router
from app.core.config import get_settings
from app.core.logging import setup_logging
from app.db.redis import create_redis_client
from app.db.session import async_session_factory
from app.demo import cleanup_expired
from app.notifications.queue import dequeue
from app.notifications.scans import run_all_scans
from app.notifications.tasks import process_task
from app.services.billing_service import downgrade_expired_subscriptions

logger = logging.getLogger(__name__)

# Как часто чистить устаревшие демо-данные (секунды).
_DEMO_CLEANUP_INTERVAL_SECONDS = 3600
# Как часто проверять истёкшие платные подписки и откатывать их на free (секунды).
_SUBSCRIPTION_EXPIRY_INTERVAL_SECONDS = 3600


async def _cleanup_demo(ttl_hours: int) -> None:
    """Удаляет устаревшие демо-данные (отдельная сессия на прогон)."""
    try:
        async with async_session_factory() as db:
            await cleanup_expired(db, ttl_hours=ttl_hours)
    except Exception:
        logger.exception("Ошибка очистки демо-данных")


async def _downgrade_expired_subscriptions() -> None:
    """Переводит истёкшие платные подписки на free (отдельная сессия на прогон)."""
    try:
        async with async_session_factory() as db:
            count = await downgrade_expired_subscriptions(db)
            if count:
                logger.info("Даунгрейд истёкших подписок", extra={"count": count})
    except Exception:
        logger.exception("Ошибка даунгрейда истёкших подписок")


async def _consume_queue(bot: Bot, redis: aioredis.Redis) -> None:
    """Бесконечно забирает задачи из очереди и отправляет уведомления."""
    while True:
        try:
            task = await dequeue(redis, block_seconds=5)
            if task is None:
                continue
            async with async_session_factory() as db:
                await process_task(task, db=db, bot=bot, redis=redis)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Ошибка обработки задачи уведомления")


async def main() -> None:
    """Точка входа воркера."""
    settings = get_settings()
    setup_logging(debug=settings.debug)

    if not settings.telegram_bot_token:
        logger.error("TELEGRAM_BOT_TOKEN не задан — воркер не может работать")
        return

    bot = Bot(token=settings.telegram_bot_token)
    redis = create_redis_client()

    dp = Dispatcher()
    dp.include_router(router)
    # Зависимости, доступные хэндлерам как именованные аргументы.
    dp["session_factory"] = async_session_factory
    dp["redis"] = redis

    scheduler = AsyncIOScheduler()
    scheduler.add_job(
        run_all_scans,
        "interval",
        seconds=settings.scheduler_interval_seconds,
        args=[async_session_factory, bot],
        max_instances=1,
        coalesce=True,
    )
    # Чистку планируем всегда: если демо выключат после использования, оставшиеся
    # демо-гости всё равно будут удалены по TTL. При отсутствии демо-данных прогон дешёвый.
    scheduler.add_job(
        _cleanup_demo,
        "interval",
        seconds=_DEMO_CLEANUP_INTERVAL_SECONDS,
        args=[settings.demo_ttl_hours],
        max_instances=1,
        coalesce=True,
    )
    scheduler.add_job(
        _downgrade_expired_subscriptions,
        "interval",
        seconds=_SUBSCRIPTION_EXPIRY_INTERVAL_SECONDS,
        max_instances=1,
        coalesce=True,
    )
    scheduler.start()

    logger.info("Воркер уведомлений запущен")
    consumer = asyncio.create_task(_consume_queue(bot, redis))
    try:
        await dp.start_polling(bot)
    finally:
        consumer.cancel()
        scheduler.shutdown(wait=False)
        await bot.session.close()
        await redis.aclose()


if __name__ == "__main__":
    asyncio.run(main())
