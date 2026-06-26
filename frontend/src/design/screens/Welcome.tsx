import type { SVGProps } from "react";

import { Check, Drum, Music } from "@/design/icons";
import { Mark, RoleChip } from "@/design/ui";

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
        <section className="animate-riseIn mt-10 w-full overflow-hidden rounded-4xl bg-card shadow-warmLg">
          <div className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                  через 2 дня
                </p>

                <h2 className="mt-2 font-sans text-[1.75rem] font-bold leading-tight text-ink">
                  Воскресенье, 11:00
                </h2>

                <p className="mt-1.5 truncate text-[14px] text-muted">
                  Основное богослужение · Основная
                </p>
              </div>

              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-ink font-display leading-none text-paper">
                <span className="text-[11px] font-sans font-semibold uppercase">Вс</span>
                <span className="text-xl">22</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <RoleChip>
                <Drum width={13} height={13} /> Барабаны
              </RoleChip>
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-sage">
                <Check width={14} height={14} strokeWidth={2.6} />
                Буду
              </span>
            </div>
          </div>

          <div className="border-t border-lineSoft bg-paper/70 px-6 py-5">
            <ul className="space-y-4">
              {VALUE_PROPS.map(({ Icon, title, desc }) => (
                <li key={title} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emberSoft text-emberStrong">
                    <Icon width={15} height={15} />
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold text-ink">{title}</p>
                    <p className="text-[12px] leading-relaxed text-muted">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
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
