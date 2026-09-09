import type { Config } from "tailwindcss";

// Дизайн-токены Tonika — направление «Песенник → Сцена».
// Тёплый «бумажный» мир планирования (day) превращается в тёмную «сцену» в live mode.
// Доминирующий тёплый фон + резкий янтарный акцент (см. innovative UX skill).
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // — Day (светлый «бумажный» мир). Завязаны на CSS-переменные —
        //   так одно «настроение» палитры меняется через data-theme.
        paper: "var(--c-paper)",
        paper2: "var(--c-paper2)",
        card: "var(--c-card)",
        line: "var(--c-line)",
        lineSoft: "var(--c-line-soft)",
        ink: "var(--c-ink)",
        inkSoft: "var(--c-ink-soft)",
        muted: "var(--c-muted)",

        // — Главный акцент (меняется по теме)
        ember: "var(--c-accent)",
        emberStrong: "var(--c-accent-strong)",
        emberSoft: "var(--c-accent-soft)",
        // Текст поверх заливки ember — зависит от темы (в wax акцент светлый).
        onAccent: "var(--c-on-accent)",

        // — Статусы (семантика, стабильны между темами)
        claret: "#8A3A33",
        claretSoft: "#F2DBD4",
        sage: "#6E8A57",
        sageSoft: "#E3EDD6",

        // — Stage (тёмный мир live mode)
        stage: "#171008",
        stage2: "#211708",
        stageCard: "#2A1E0E",
        stageLine: "#3D2D17",
        stageText: "#F4E9D6",
        stageDim: "#B59B7C",
        glow: "#F0A23E",
        chord: "#F2B45C",
      },
      fontFamily: {
        display: ["'Yeseva One'", "Georgia", "serif"],
        sans: ["'Golos Text'", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      boxShadow: {
        warm: "0 18px 40px -24px rgba(74,44,12,0.45)",
        warmLg: "0 30px 60px -28px rgba(74,44,12,0.5)",
        glow: "0 0 0 1px rgba(240,162,62,0.25), 0 24px 60px -30px rgba(240,162,62,0.45)",
        inset: "inset 0 1px 0 rgba(255,255,255,0.6)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
      keyframes: {
        riseIn: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pulseDot: {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.55", transform: "scale(0.82)" },
        },
      },
      animation: {
        riseIn: "riseIn 0.5s cubic-bezier(0.22,1,0.36,1) both",
        pulseDot: "pulseDot 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
