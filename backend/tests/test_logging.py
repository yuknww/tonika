"""Тесты структурного логирования (`app.core.logging`)."""

from __future__ import annotations

import json
import logging
import sys

from app.core.logging import JsonFormatter, setup_logging


def _make_record(
    message: str = "тестовое сообщение",
    *,
    extra: dict[str, object] | None = None,
    exc_info: tuple[type[BaseException], BaseException, object] | None = None,
) -> logging.LogRecord:
    """Создаёт LogRecord для проверки форматтера."""
    record = logging.LogRecord(
        name="test.logger",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg=message,
        args=(),
        exc_info=exc_info,
    )
    if extra:
        for key, value in extra.items():
            setattr(record, key, value)
    return record


def test_json_formatter_returns_valid_json_with_required_keys() -> None:
    """`JsonFormatter` возвращает валидный JSON с обязательными полями."""
    formatter = JsonFormatter()
    payload = json.loads(formatter.format(_make_record("привет")))

    assert payload["message"] == "привет"
    assert payload["level"] == "INFO"
    assert payload["logger"] == "test.logger"
    assert isinstance(payload["timestamp"], str)
    assert payload["timestamp"]


def test_json_formatter_includes_extra_context() -> None:
    """Контекст из `extra=` попадает в JSON."""
    formatter = JsonFormatter()
    record = _make_record(extra={"team_id": "team-123"})

    payload = json.loads(formatter.format(record))

    assert payload["team_id"] == "team-123"


def test_json_formatter_includes_exc_info_with_traceback() -> None:
    """При исключении в JSON есть ключ `exc_info` с трейсбеком."""
    formatter = JsonFormatter()
    try:
        raise ValueError("ошибка для лога")
    except ValueError:
        record = _make_record(exc_info=sys.exc_info())

    payload = json.loads(formatter.format(record))

    assert "exc_info" in payload
    assert "ValueError: ошибка для лога" in payload["exc_info"]
    assert "Traceback" in payload["exc_info"]


def test_setup_logging_debug_mode() -> None:
    """В debug-режиме корневой логгер — DEBUG и один текстовый хендлер."""
    setup_logging(debug=True)
    root = logging.getLogger()

    assert root.level == logging.DEBUG
    assert len(root.handlers) == 1
    assert not isinstance(root.handlers[0].formatter, JsonFormatter)


def test_setup_logging_prod_mode() -> None:
    """Без debug корневой логгер — INFO, один хендлер с `JsonFormatter`."""
    setup_logging(debug=False)
    root = logging.getLogger()

    assert root.level == logging.INFO
    assert len(root.handlers) == 1
    assert isinstance(root.handlers[0].formatter, JsonFormatter)
