"""Очередь и доставка уведомлений (Telegram).

API кладёт задачи в Redis-очередь (`queue`), воркер их забирает и отправляет
через Telegram Bot API (`app.bot`). См. docs/architecture/notifications.md.
"""
