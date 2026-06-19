# === Этап 1: установка зависимостей ===
# Используем официальный образ uv для копирования бинарника
FROM python:3.12-slim AS deps

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /app

# Копируем только манифест — зависимости кэшируются отдельным слоем.
# При появлении uv.lock следует добавить флаг --frozen для воспроизводимых сборок.
COPY pyproject.toml .
RUN uv sync --no-dev --no-install-project

# === Этап 2: runtime ===
FROM python:3.12-slim AS runtime

# Непривилегированный пользователь — минимизируем поверхность атаки
RUN groupadd --gid 1000 app && \
    useradd --uid 1000 --gid app --no-create-home --shell /sbin/nologin app

WORKDIR /app

# Копируем виртуальное окружение из этапа deps
COPY --from=deps /app/.venv /app/.venv

# Код приложения и всё, что нужно для alembic-миграций
COPY app/ app/
COPY alembic/ alembic/
COPY alembic.ini .

USER app

EXPOSE 8000

# Миграции НЕ запускаем здесь — они выполняются отдельным шагом при деплое.
# ENV PATH="/app/.venv/bin:$PATH" не нужен — вызываем uvicorn напрямую.
CMD ["/app/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
