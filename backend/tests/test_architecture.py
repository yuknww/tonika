"""Архитектурные тесты: слои backend и контракт «сервис → роутер» держатся тестом, а не текстом.

Правила (подробно — `.cursor/rules/backend-architecture.mdc`):
- C1  роутеры не импортируют нижние слои напрямую (repositories, db, services, bot, realtime);
- C2  в `app/api/**` нет `commit/refresh/flush` — границы транзакций в сервисах;
- C3  репозитории не знают о сервисах, схемах и транспорте и не коммитят;
- C4  сервисы/схемы/модели не тянут верхние слои (`api`, `bot`);
- C5  `deps.py` — единственная точка wiring, но без бота;
- C6  модуль ≤ 400 строк;
- C7  в роутерах нет `model_validate`/`model_dump` — маппинг живёт в сервисе;
- C8  у эндпоинтов нет ответа `dict[...]` — только Pydantic-схема;
- C9  публичные методы `*Service` не возвращают ORM-модель, dataclass или кортеж;
- C10 между модулями сервисов нет циклов импортов;
- C11 нет относительных импортов.

Allowlist'ы ниже — известные нарушения на момент введения теста. Рэтчет только вниз:
исправил нарушение — убери запись (устаревшая запись тоже валит тест); новая запись
добавляется только с обоснованием в описании коммита.
"""

from __future__ import annotations

import ast
from collections.abc import Callable, Iterable
from pathlib import Path

from tests.archlint import (
    APP_ROOT,
    dict_return_count,
    forbidden_imports,
    import_cycles,
    iter_modules,
    line_count,
    method_call_count,
    parse,
    rel,
    relative_import_count,
    service_return_violations,
    session_call_count,
)

ROUTES_ROOT = APP_ROOT / "api" / "routes"
MAX_MODULE_LINES = 400

# ---------------------------------------------------------------------------
# Allowlist'ы (текущие нарушения; уменьшаются по мере рефакторинга)
# ---------------------------------------------------------------------------

# C1. Роутеры, которые пока импортируют нижние слои напрямую.
ROUTE_IMPORTS_ALLOWLIST: dict[str, frozenset[str]] = {
    "app/api/routes/admin.py": frozenset({"app.services.admin_service"}),
    "app/api/routes/events.py": frozenset({"app.services.event_service"}),
    "app/api/routes/health.py": frozenset({"app.db.session"}),
    "app/api/routes/invites.py": frozenset({"app.realtime.builders", "app.repositories"}),
    "app/api/routes/leader.py": frozenset({"app.realtime.builders", "app.repositories"}),
    "app/api/routes/notifications.py": frozenset({"app.bot.handlers", "app.repositories"}),
    "app/api/routes/realtime.py": frozenset({"app.repositories"}),
    "app/api/routes/setlists.py": frozenset({"app.services.setlist_service"}),
}
# Что роутеру брать нельзя — и единственное исключение: SSE-роутер пишет в менеджер подключений.
ROUTE_FORBIDDEN_PREFIXES = ("app.repositories", "app.db", "app.services", "app.bot", "app.realtime")
ROUTE_ALLOWED_EXCEPTIONS: dict[str, tuple[str, ...]] = {
    "app/api/routes/realtime.py": ("app.realtime.connections",),
}

# C2. Вызовы commit/refresh/flush в HTTP-слое.
API_SESSION_CALLS_ALLOWLIST: dict[str, int] = {
    "app/api/routes/notifications.py": 4,
}

# C4. Схема импортирует детектор типов файлов из сервисов — вынести в нейтральный модуль.
SCHEMA_IMPORTS_ALLOWLIST: dict[str, frozenset[str]] = {
    "app/schemas/song_import.py": frozenset({"app.services.song_import.extractors.detect"}),
}

# C6. Файлы выше потолка; значение — текущий размер (расти нельзя, уменьшаться можно).
OVERSIZED_MODULES_ALLOWLIST: dict[str, int] = {
    "app/bot/formatters.py": 452,
    "app/notifications/dispatch.py": 606,
    "app/services/billing_service.py": 444,
    "app/services/event_service.py": 506,
    "app/services/leader_service.py": 446,
    "app/services/prepare_service.py": 492,
    "app/services/song_import/service.py": 420,
}

# C7. Маппинг ORM → Read пока в роутерах.
ROUTE_MODEL_VALIDATE_ALLOWLIST: dict[str, int] = {
    "app/api/routes/admin.py": 1,
    "app/api/routes/auth.py": 7,
    "app/api/routes/events.py": 6,
    "app/api/routes/files.py": 1,
    "app/api/routes/invites.py": 3,
    "app/api/routes/live.py": 1,
    "app/api/routes/materials.py": 6,
    "app/api/routes/notifications.py": 4,
    "app/api/routes/setlists.py": 3,
    "app/api/routes/songs.py": 12,
    "app/api/routes/teams.py": 7,
}

# C8. Эндпоинты, отвечающие голым словарём.
ROUTE_DICT_RETURN_ALLOWLIST: dict[str, int] = {
    "app/api/routes/health.py": 2,
    "app/api/routes/notifications.py": 2,
}

# C9. Публичные методы сервисов, возвращающие ORM/dataclass/кортеж (число на файл).
SERVICE_RETURN_ALLOWLIST: dict[str, int] = {
    "app/services/admin_service.py": 5,
    "app/services/auth_service.py": 6,
    "app/services/event_service.py": 7,
    "app/services/file_service.py": 3,
    "app/services/invite_service.py": 4,
    "app/services/live_service.py": 1,
    "app/services/material_service.py": 6,
    "app/services/setlist_service.py": 6,
    "app/services/song_import/service.py": 1,
    "app/services/song_service.py": 8,
    "app/services/team_service.py": 8,
}


# ---------------------------------------------------------------------------
# Рэтчет: фактическое ≤ разрешённого, устаревшие записи — тоже ошибка
# ---------------------------------------------------------------------------


def _assert_ratchet(actual: dict[str, int], allowed: dict[str, int], *, rule: str) -> None:
    """Сравнивает счётчики нарушений с allowlist'ом: рост запрещён, устаревшие записи — убрать."""
    problems: list[str] = []
    for path, count in sorted(actual.items()):
        limit = allowed.get(path, 0)
        if count > limit:
            problems.append(f"{path}: {count} > {limit} (новое нарушение)")
    for path in sorted(set(allowed) - set(actual)):
        problems.append(f"{path}: нарушений больше нет — убери запись из allowlist")
    assert not problems, f"{rule}:\n  " + "\n  ".join(problems)


def _assert_ratchet_sets(
    actual: dict[str, frozenset[str]],
    allowed: dict[str, frozenset[str]],
    *,
    rule: str,
) -> None:
    """То же для множеств (например, импортов): лишние элементы и устаревшие записи — ошибка."""
    problems: list[str] = []
    for path, modules in sorted(actual.items()):
        extra = modules - allowed.get(path, frozenset())
        if extra:
            problems.append(f"{path}: недопустимые импорты {sorted(extra)}")
    for path, modules in sorted(allowed.items()):
        stale = modules - actual.get(path, frozenset())
        if stale:
            problems.append(f"{path}: импортов {sorted(stale)} больше нет — убери из allowlist")
    assert not problems, f"{rule}:\n  " + "\n  ".join(problems)


def _forbidden_by_file(
    root: Path,
    forbidden: Iterable[str],
    *,
    exceptions: dict[str, tuple[str, ...]] | None = None,
) -> dict[str, frozenset[str]]:
    result: dict[str, frozenset[str]] = {}
    for path in iter_modules(root):
        allowed = (exceptions or {}).get(rel(path), ())
        found = forbidden_imports(parse(path), forbidden, allowed=allowed)
        if found:
            result[rel(path)] = found
    return result


def _count_by_file(root: Path, counter: Callable[[ast.Module], int]) -> dict[str, int]:
    result: dict[str, int] = {}
    for path in iter_modules(root):
        count = counter(parse(path))
        if count:
            result[rel(path)] = count
    return result


# ---------------------------------------------------------------------------
# Тесты
# ---------------------------------------------------------------------------


def test_c1_routes_do_not_import_lower_layers() -> None:
    """Роутер знает только `app.api.deps`, схемы и типы моделей для `Depends`."""
    actual = _forbidden_by_file(
        ROUTES_ROOT, ROUTE_FORBIDDEN_PREFIXES, exceptions=ROUTE_ALLOWED_EXCEPTIONS
    )
    _assert_ratchet_sets(actual, ROUTE_IMPORTS_ALLOWLIST, rule="C1 импорты в роутерах")


def test_c2_no_transactions_in_api_layer() -> None:
    """`commit/refresh/flush` — ответственность сервиса."""
    actual = _count_by_file(APP_ROOT / "api", session_call_count)
    _assert_ratchet(actual, API_SESSION_CALLS_ALLOWLIST, rule="C2 транзакции в api/")


def test_c3_repositories_are_pure_data_access() -> None:
    """Репозиторий не импортирует верхние слои и не управляет транзакцией."""
    imports = _forbidden_by_file(
        APP_ROOT / "repositories",
        ("app.services", "app.schemas", "app.api", "app.realtime", "app.notifications", "app.bot"),
    )
    assert imports == {}, f"C3 импорты в репозиториях: {imports}"
    commits = _count_by_file(
        APP_ROOT / "repositories",
        lambda tree: session_call_count(tree, methods=frozenset({"commit"})),
    )
    assert commits == {}, f"C3 commit в репозиториях: {commits}"


def test_c4_lower_layers_do_not_import_upper_layers() -> None:
    """Сервисы, схемы и модели не зависят от HTTP-слоя и бота."""
    services = _forbidden_by_file(APP_ROOT / "services", ("app.api", "app.bot"))
    assert services == {}, f"C4 импорты в сервисах: {services}"
    schemas = _forbidden_by_file(
        APP_ROOT / "schemas", ("app.api", "app.bot", "app.services", "app.repositories")
    )
    _assert_ratchet_sets(schemas, SCHEMA_IMPORTS_ALLOWLIST, rule="C4 импорты в схемах")
    models = _forbidden_by_file(
        APP_ROOT / "models", ("app.api", "app.services", "app.repositories", "app.schemas")
    )
    assert models == {}, f"C4 импорты в моделях: {models}"


def test_c5_deps_is_wiring_without_bot() -> None:
    """`deps.py` собирает сервисы и репозитории, но не знает про Telegram-бота."""
    found = forbidden_imports(parse(APP_ROOT / "api" / "deps.py"), ("app.bot",))
    assert found == frozenset(), f"C5 deps.py импортирует бота: {sorted(found)}"


def test_c6_modules_fit_size_limit() -> None:
    """Модуль ≤ 400 строк; известные исключения могут только уменьшаться."""
    actual = {
        rel(path): size
        for path in iter_modules(APP_ROOT)
        if (size := line_count(path)) > MAX_MODULE_LINES
    }
    _assert_ratchet(actual, OVERSIZED_MODULES_ALLOWLIST, rule="C6 размер модулей")


def test_c7_routes_do_not_map_models() -> None:
    """`model_validate`/`model_dump` — только в сервисах."""
    actual = _count_by_file(
        ROUTES_ROOT, lambda tree: method_call_count(tree, ("model_validate", "model_dump"))
    )
    _assert_ratchet(actual, ROUTE_MODEL_VALIDATE_ALLOWLIST, rule="C7 маппинг в роутерах")


def test_c8_endpoints_return_schemas_not_dicts() -> None:
    """Ответ эндпоинта — Pydantic-схема с `response_model`, не словарь."""
    actual = _count_by_file(ROUTES_ROOT, dict_return_count)
    _assert_ratchet(actual, ROUTE_DICT_RETURN_ALLOWLIST, rule="C8 dict в ответах роутеров")


def test_c9_services_return_read_schemas() -> None:
    """Публичные методы `*Service` возвращают `...Read`/`None`, а не ORM, dataclass или кортеж."""
    actual: dict[str, int] = {}
    details: list[str] = []
    for path in iter_modules(APP_ROOT / "services"):
        violations = service_return_violations(parse(path))
        if violations:
            actual[rel(path)] = len(violations)
            details.extend(f"{rel(path)}: {item}" for item in violations)
    try:
        _assert_ratchet(actual, SERVICE_RETURN_ALLOWLIST, rule="C9 типы возврата сервисов")
    except AssertionError as exc:  # добавляем список методов, чтобы было видно, что чинить
        raise AssertionError(f"{exc}\nМетоды:\n  " + "\n  ".join(details)) from None


def test_c10_services_have_no_import_cycles() -> None:
    """Композиция сервисов односторонняя."""
    cycles = import_cycles(APP_ROOT / "services", "app.services")
    assert cycles == [], f"C10 циклы импортов между сервисами: {cycles}"


def test_c11_no_relative_imports() -> None:
    """Только абсолютные импорты внутри `app` (см. python-style.mdc)."""
    actual = _count_by_file(APP_ROOT, relative_import_count)
    assert actual == {}, f"C11 относительные импорты: {actual}"
