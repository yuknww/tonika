/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// На хосте — localhost; в docker-compose задаётся http://backend:8000
const devProxyTarget = process.env.VITE_DEV_PROXY_TARGET ?? "http://localhost:8000";

// PWA с первого дня: офлайн-кэш для открытых сет-листов и live mode (см. docs/architecture/chords.md).
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // Иконки из manifest.icons попадают в precache сами (includeManifestIcons по умолчанию true),
      // а вот фавиконка и apple-touch — нет: перечисляем их явно, иначе офлайн вкладка теряет значок.
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Tonika",
        short_name: "Tonika",
        description: "Платформа для worship-команд: служения, сет-листы, аккорды, разборы",
        // Токены темы «воск» (index.css): chrome ОС стоит над липкой шапкой bg-paper/90,
        // сплэш — над тем же bg-paper. Прежние #D89B4A/#F8F3EA не были токенами вообще.
        theme_color: "#F4EAD9",
        background_color: "#F4EAD9",
        display: "standalone",
        start_url: "/",
        // purpose: "any" — намеренно без maskable-варианта: буква занимает почти всё поле,
        // и круглая маска Android срезала бы засечки. Для maskable нужен отдельный файл с полями.
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: devProxyTarget,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on("proxyRes", (proxyRes) => {
            if (proxyRes.headers["content-type"]?.includes("text/event-stream")) {
              proxyRes.headers["cache-control"] = "no-cache";
              proxyRes.headers["x-accel-buffering"] = "no";
            }
          });
        },
      },
    },
  },
  test: {
    globals: false,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
