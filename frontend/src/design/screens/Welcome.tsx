import type { SVGProps } from "react";

import { Drum, Music, Play } from "@/design/icons";
import { Mark } from "@/design/ui";

// Иконка Telegram (paper plane) — не входит в icons.tsx, инлайновая.
function TelegramPlane(p: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={20}
      height={20}
      {...p}
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

// Иконка телефона — для value prop «Live mode».
function PhoneScreen(p: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={20}
      height={20}
      {...p}
    >
      <rect x="5" y="2" width="14" height="20" rx="2.5" />
      <path d="M9 18h6" />
    </svg>
  );
}

const VALUE_PROPS = [
  {
    Icon: Music,
    title: "Сет-листы и роли",
    desc: "Всё в одном месте, а не в пяти чатах",
  },
  {
    Icon: PhoneScreen,
    title: "Live mode на телефоне",
    desc: "Аккорды и структура прямо во время служения",
  },
  {
    Icon: TelegramPlane,
    title: "Подтверждение участия в Telegram",
    desc: "Команда отвечает там, где уже общается",
  },
] as const;

export function Welcome() {
  return (
    <div
      data-theme="wax"
      className="day-bg flex min-h-screen w-full flex-col items-center justify-center px-5 py-14"
    >
      <div className="flex w-full max-w-md flex-col items-center">
        {/* ─── Бренд-блок ─── */}
        <div className="animate-riseIn flex flex-col items-center text-center">
          <Mark size={56} />
          <h1 className="mt-4 font-display text-[2.5rem] leading-none tracking-tight text-ink">
            Tonika
          </h1>
          <p className="mt-2.5 max-w-[22rem] text-balance text-center text-[15px] leading-relaxed text-muted">
            Собирайте служение без хаоса в чатах
          </p>
        </div>

        {/* ─── Hero-карточка: витрина продукта ─── */}
        <section className="animate-riseIn mt-10 w-full overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage p-6 text-stageText shadow-warmLg">
          {/* Мини-превью ближайшего служения */}
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-glow">
              <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-glow" />
              Ближайшее
            </span>
            <span className="font-mono text-[12px] text-stageDim">через 2 дня</span>
          </div>

          <p className="mt-4 font-mono text-[13px] uppercase tracking-[0.14em] text-stageDim">
            Вс · 22 июня · 11:00
          </p>
          <h2 className="mt-1 text-balance font-display text-[1.75rem] leading-[1.1] text-stageText">
            Основное богослужение
          </h2>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-stageText">
              <Music width={13} height={13} /> 5 песен
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-stageText">
              <Drum width={13} height={13} /> Барабаны
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sageSoft/20 px-2.5 py-1 text-[12px] font-semibold text-[#a8d48a]">
              <Play width={11} height={11} /> Буду
            </span>
          </div>

          {/* Разделитель */}
          <div className="my-5 border-t border-stageLine" />

          {/* Ценностные предложения */}
          <ul className="space-y-4">
            {VALUE_PROPS.map(({ Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10 text-glow">
                  <Icon width={15} height={15} />
                </span>
                <div>
                  <p className="text-[14px] font-semibold text-stageText">{title}</p>
                  <p className="text-[12px] leading-relaxed text-stageDim">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ─── CTA ─── */}
        <div className="mt-8 w-full">
          <button className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]">
            <TelegramPlane width={18} height={18} />
            Войти через Telegram
          </button>
          <p className="mt-3 text-center text-[12px] text-muted">
            Нажимая «Войти», вы соглашаетесь с{" "}
            <span className="underline decoration-muted/50 underline-offset-2">условиями</span>
          </p>
        </div>

        {/* ─── Сноска ─── */}
        <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-muted/50">
          Пока только через Telegram
        </p>
      </div>
    </div>
  );
}
