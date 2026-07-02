# === Этап 1: сборка фронтенда ===
FROM node:22-alpine AS builder

# pnpm@10+ требует node:sqlite; пока зафиксирован 9.x для совместимости lockfile
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

WORKDIR /app

# Зависимости — отдельный слой для кэша Docker
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Копируем исходный код и собираем статику
COPY . .
ARG VITE_SUPPORT_CONTACT_URL=https://app.tonika.space
ENV VITE_SUPPORT_CONTACT_URL=$VITE_SUPPORT_CONTACT_URL
RUN pnpm build

# === Этап 2: nginx-сервер со скомпилированной статикой ===
FROM nginx:alpine AS runtime

# Копируем собранный фронтенд
COPY --from=builder /app/dist /usr/share/nginx/html

# Nginx-конфиг с SPA-fallback (try_files → index.html)
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
