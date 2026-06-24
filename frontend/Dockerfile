# === Этап 1: сборка фронтенда ===
FROM node:20-alpine AS builder

# pnpm@10+ требует node:sqlite (Node 22+); в образе node:20 — фиксируем 9.x
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

WORKDIR /app

# Зависимости — отдельный слой для кэша Docker
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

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
