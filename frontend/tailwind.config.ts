import type { Config } from "tailwindcss";

// Дизайн-токены «тёплой» палитры Tonika (см. контекст продукта).
// Палитра вынесена в токены, чтобы при желании легко сменить стиль.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F8F3EA",
        paper2: "#FFFDF8",
        cardSoft: "#F3E8D8",
        line: "#E6D8C7",
        ink: "#211B16",
        muted: "#7D6D5F",
        coffee: "#3B2A20",
        cocoa: "#5B3A28",
        caramel: "#D89B4A",
        caramelSoft: "#FFF1D8",
        sage: "#7C8B63",
        sageSoft: "#E8F0DF",
        clay: "#B56F3A",
        claySoft: "#F3E2D5",
        plum: "#7B5D7E",
        plumSoft: "#EEE8F0",
      },
      fontFamily: {
        sans: ["Inter", "Manrope", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
