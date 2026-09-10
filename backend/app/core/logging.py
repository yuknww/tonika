"""Настройка структурного логирования.

См. правило `.cursor/rules/observability.mdc`: по логам должно быть понятно,
что сломалось, где и в каком контексте. В dev — читаемый формат, в проде — JSON.

Здесь же `swallow_side_effect` — общий способ не ронять запрос из-за побочного эффекта,
выполняемого после `commit`.
"""

import json
import logging
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any


class JsonFormatter(logging.Formatter):
    """Форматтер логов в JSON для продакшена (удобно для сбора и поиска)."""

    def format(self, record: logging.LogRecord) -> str:
        """Сериализует запись лога в одну JSON-строку вместе с контекстом из `extra`."""
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        # Контекст из extra=... (team_id, user_id, request_id и т.п.)
        for key, value in record.__dict__.items():
            if key not in _RESERVED_LOG_KEYS and not key.startswith("_"):
                payload[key] = value
        if record.exc_info:
            payload["exc_info"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


_RESERVED_LOG_KEYS = set(logging.LogRecord("", 0, "", 0, "", None, None).__dict__.keys()) | {
    "message",
    "asctime",
}


def setup_logging(*, debug: bool) -> None:
    """Конфигурирует корневой логгер. В dev — текст, иначе — JSON."""
    handler = logging.StreamHandler(sys.stdout)
    if debug:
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)-8s %(name)s | %(message)s")
        )
    else:
        handler.setFormatter(JsonFormatter())

    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(logging.DEBUG if debug else logging.INFO)


@contextmanager
def swallow_side_effect(logger: logging.Logger, message: str, **context: Any) -> Iterator[None]:
    """Логирует и подавляет сбой побочного эффекта, выполняемого после `commit`.

    Данные уже зафиксированы, откатить их нельзя, поэтому упавшая публикация в SSE или
    постановка задачи в очередь не должна превращать успешную операцию в 500: клиент
    получил бы ошибку на том, что на самом деле выполнено, а повтор упёрся бы в конфликт.

    Args:
        logger: логгер вызывающего модуля — чтобы запись осталась в его пространстве имён.
        message: что именно не удалось, на русском.
        **context: поля для `extra` (идентификаторы команды, события, участника).
    """
    try:
        yield
    except Exception:
        logger.exception(message, extra=context)
