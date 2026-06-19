# === Этап 1: сборка фронтенда ===
FROM node:20-alpine AS builder

# Активируем corepack для управления pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Зависимости — отдельный слой для кэша Docker
COPY package.json .
# pnpm-lock.yaml отсутствует в проекте — используем обычный install.
# При появлении lock-файла следует заменить на: pnpm install --frozen-lockfile
RUN pnpm install

# Копируем исходный код и собираем статику
COPY . .
RUN pnpm build

# === Этап 2: nginx-сервер со скомпилированной статикой ===
FROM nginx:alpine AS runtime

# Копируем собранный фронтенд
COPY --from=builder /app/dist /usr/share/nginx/html

# Nginx-конфиг с SPA-fallback (try_files → index.html)
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
