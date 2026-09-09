"""Помощники архитектурных тестов: разбор импортов, вызовов и аннотаций через `ast`.

Только стандартная библиотека. Модуль не знает бизнес-логики проекта — лишь то, что код
живёт в `backend/app`. Используется из `tests/test_architecture.py`; правила и allowlist'ы —
там, здесь — механика.
"""

from __future__ import annotations

import ast
from collections.abc import Iterable, Iterator
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
APP_ROOT = BACKEND_ROOT / "app"

SESSION_METHODS = frozenset({"commit", "refresh", "flush"})
SESSION_RECEIVERS = frozenset({"db", "session", "_db"})


def iter_modules(root: Path = APP_ROOT) -> Iterator[Path]:
    """Все `.py`-файлы под `root` (без `__pycache__`) в стабильном порядке."""
    for path in sorted(root.rglob("*.py")):
        if "__pycache__" not in path.parts:
            yield path


def rel(path: Path) -> str:
    """Путь относительно `backend/` в POSIX-виде — ключ для allowlist'ов."""
    return path.relative_to(BACKEND_ROOT).as_posix()


def module_name(path: Path) -> str:
    """Полное имя модуля (`app.services.song_service`); `__init__.py` — имя пакета."""
    parts = path.relative_to(BACKEND_ROOT).with_suffix("").parts
    if parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join(parts)


def parse(path: Path) -> ast.Module:
    """Разбирает файл в AST (аннотации остаются выражениями даже с `from __future__`)."""
    return ast.parse(path.read_text(encoding="utf-8"), filename=str(path))


def line_count(path: Path) -> int:
    """Число строк в файле (как `wc -l` для файла с завершающим переводом строки)."""
    return len(path.read_text(encoding="utf-8").splitlines())


def imported_modules(tree: ast.Module, *, with_names: bool = False) -> set[str]:
    """Имена импортируемых модулей.

    `import a.b` → `a.b`; `from a.b import c` → `a.b` (и `a.b.c`, если `with_names=True` —
    нужно для графа зависимостей, где `from app.services import billing_service` означает
    зависимость от `app.services.billing_service`). Относительные импорты не учитываются —
    их считает `relative_import_count`.
    """
    result: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            result.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            result.add(node.module)
            if with_names:
                result.update(f"{node.module}.{alias.name}" for alias in node.names)
    return result


def relative_import_count(tree: ast.Module) -> int:
    """Сколько относительных импортов (`from . import x`) в модуле."""
    return sum(1 for node in ast.walk(tree) if isinstance(node, ast.ImportFrom) and node.level > 0)


def matches(module: str, prefixes: Iterable[str]) -> bool:
    """Модуль равен одному из префиксов или лежит под ним (`a.b` ⊂ `a`)."""
    return any(module == prefix or module.startswith(prefix + ".") for prefix in prefixes)


def forbidden_imports(
    tree: ast.Module,
    forbidden: Iterable[str],
    *,
    allowed: Iterable[str] = (),
) -> frozenset[str]:
    """Импорты модуля под запрещёнными префиксами, кроме явно разрешённых."""
    forbidden = tuple(forbidden)
    allowed = tuple(allowed)
    return frozenset(
        module
        for module in imported_modules(tree)
        if matches(module, forbidden) and not matches(module, allowed)
    )


def _receiver_name(node: ast.expr) -> str | None:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return node.attr
    return None


def session_call_count(
    tree: ast.Module,
    *,
    methods: frozenset[str] = SESSION_METHODS,
    receivers: frozenset[str] = SESSION_RECEIVERS,
) -> int:
    """Число вызовов `db.commit()` / `self._db.refresh()` / … на объекте сессии.

    Получатель ограничен именами `db`/`session`/`_db`, чтобы `service.refresh(...)`
    не считался ложным срабатыванием.
    """
    count = 0
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and node.func.attr in methods
            and _receiver_name(node.func.value) in receivers
        ):
            count += 1
    return count


def method_call_count(tree: ast.Module, methods: Iterable[str]) -> int:
    """Число вызовов методов с указанными именами на любом получателе."""
    wanted = frozenset(methods)
    return sum(
        1
        for node in ast.walk(tree)
        if isinstance(node, ast.Call)
        and isinstance(node.func, ast.Attribute)
        and node.func.attr in wanted
    )


def _annotation_names(annotation: ast.expr) -> set[str]:
    return {node.id for node in ast.walk(annotation) if isinstance(node, ast.Name)}


def dict_return_count(tree: ast.Module) -> int:
    """Число функций с аннотацией результата `dict[...]` или `dict`."""
    count = 0
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef) and node.returns is not None:
            returns = node.returns
            target = returns.value if isinstance(returns, ast.Subscript) else returns
            if isinstance(target, ast.Name) and target.id == "dict":
                count += 1
    return count


def orm_names(tree: ast.Module) -> set[str]:
    """Имена, импортированные из `app.models.*` (кроме `enums` — это не ORM-модели)."""
    names: set[str] = set()
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.ImportFrom)
            and node.module
            and matches(node.module, ("app.models",))
            and node.module != "app.models.enums"
        ):
            names.update(alias.asname or alias.name for alias in node.names)
    return names


def dataclass_names(tree: ast.Module) -> set[str]:
    """Имена классов модуля, объявленных через `@dataclass` (в любой форме декоратора)."""
    names: set[str] = set()
    for node in ast.walk(tree):
        if not isinstance(node, ast.ClassDef):
            continue
        for decorator in node.decorator_list:
            target = decorator.func if isinstance(decorator, ast.Call) else decorator
            if (isinstance(target, ast.Name) and target.id == "dataclass") or (
                isinstance(target, ast.Attribute) and target.attr == "dataclass"
            ):
                names.add(node.name)
    return names


def service_return_violations(tree: ast.Module) -> tuple[str, ...]:
    """Публичные методы классов `*Service`, возвращающие ORM-модель, dataclass или кортеж.

    Контракт слоя: наружу из сервиса уходят только Pydantic-схемы (`...Read`) или `None`.
    Возвращает строки вида `SongService.get_detail -> SongDetail` для читаемого diff.
    """
    orm = orm_names(tree)
    dataclasses = dataclass_names(tree)
    violations: list[str] = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.ClassDef) or not node.name.endswith("Service"):
            continue
        for item in node.body:
            if not isinstance(item, ast.FunctionDef | ast.AsyncFunctionDef):
                continue
            if item.name.startswith("_") or item.returns is None:
                continue
            names = _annotation_names(item.returns)
            if names & orm or names & dataclasses or "tuple" in names:
                violations.append(f"{node.name}.{item.name} -> {ast.unparse(item.returns)}")
    return tuple(violations)


def import_cycles(root: Path, package: str) -> list[tuple[str, ...]]:
    """Циклы импортов между модулями пакета `package` (например `app.services`).

    Импорт вида `from app.services import x` резолвится к самому длинному известному
    модулю (`app.services.x`), чтобы зависимость не терялась за именем пакета.
    """
    modules = {module_name(path): path for path in iter_modules(root)}
    known = sorted(modules, key=len, reverse=True)

    def resolve(name: str) -> str | None:
        return next((module for module in known if matches(name, (module,))), None)

    graph: dict[str, set[str]] = {}
    for module, path in modules.items():
        deps: set[str] = set()
        for imported in imported_modules(parse(path), with_names=True):
            if not matches(imported, (package,)):
                continue
            resolved = resolve(imported)
            if resolved is not None and resolved != module:
                deps.add(resolved)
        graph[module] = deps

    cycles: list[tuple[str, ...]] = []
    state: dict[str, int] = {}  # 1 — в обходе, 2 — завершён
    stack: list[str] = []

    def visit(module: str) -> None:
        state[module] = 1
        stack.append(module)
        for dep in sorted(graph.get(module, ())):
            if state.get(dep) == 1:
                cycles.append((*stack[stack.index(dep) :], dep))
            elif dep not in state:
                visit(dep)
        stack.pop()
        state[module] = 2

    for module in sorted(graph):
        if module not in state:
            visit(module)
    return sorted(set(cycles))
