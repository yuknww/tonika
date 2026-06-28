# === Этап 1: установка зависимостей ===
# Используем официальный образ uv для копирования бинарника
FROM python:3.12-slim AS deps

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /app

# Устойчивость к медленному/нестабильному PyPI на VPS при деплое.
ENV UV_LINK_MODE=copy \
    UV_HTTP_CONNECT_TIMEOUT=60 \
    UV_HTTP_TIMEOUT=120 \
    UV_HTTP_RETRIES=6

# Копируем манифест и lock — зависимости кэшируются отдельным слоем.
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project

# === Этап 2: runtime ===
FROM python:3.12-slim AS runtime

# Непривилегированный пользователь — минимизируем поверхность атаки
RUN groupadd --gid 1000 app && \
    useradd --uid 1000 --gid app --no-create-home --shell /sbin/nologin app

WORKDIR /app

# uv нужен в dev (docker-compose) для `uv sync` при смене зависимостей
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Копируем виртуальное окружение из этапа deps
COPY --from=deps /app/.venv /app/.venv

# Манифест для uv sync в dev (код монтируется volume-ом поверх)
COPY pyproject.toml uv.lock ./

# Код приложения и всё, что нужно для alembic-миграций
COPY app/ app/
COPY alembic/ alembic/
COPY alembic.ini .

RUN chown -R app:app /app

USER app

EXPOSE 8000

# Миграции НЕ запускаем здесь — они выполняются отдельным шагом при деплое.
# ENV PATH="/app/.venv/bin:$PATH" не нужен — вызываем uvicorn напрямую.
CMD ["/app/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
