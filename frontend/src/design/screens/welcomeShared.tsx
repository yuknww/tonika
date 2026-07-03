import type { ReactNode, SVGProps } from "react";

import { Bell, Music, Scroll, Users } from "@/design/icons";
import { Mark } from "@/design/ui";

export function TelegramPlane(p: SVGProps<SVGSVGElement>) {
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

export const VALUE_PROPS = [
  {
    Icon: Music,
    title: "Сет-листы и песни",
    desc: "Всё в одном месте",
  },
  {
    Icon: PhoneScreen,
    title: "Live mode на телефоне",
    desc: "Аккорды, структура и подсказки прямо во время служения",
  },
  {
    Icon: Scroll,
    title: "База песен и разборы",
    desc: "Единая база песен команды и разборы на каждую партию",
  },
  {
    Icon: Users,
    title: "Назначение на служение",
    desc: "Назначайте участников и собирайте подтверждения",
  },
  {
    Icon: Bell,
    title: "Напоминания в Telegram",
    desc: "Бот напомнит о служении и попросит подтвердить участие",
  },
] as const;

/** Белая карточка со списком преимуществ welcome-экрана. */
export function WelcomeValuePropsCard() {
  return (
    <section className="animate-riseIn mt-10 w-full rounded-4xl bg-card p-6 shadow-warmLg">
      <ul className="w-full">
        {VALUE_PROPS.map(({ Icon, title, desc }, i) => (
          <li
            key={title}
            className={`flex items-start gap-3.5 py-3 ${i > 0 ? "border-t border-lineSoft" : ""}`}
          >
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink/5 text-inkSoft">
              <Icon width={16} height={16} />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-ink">{title}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{desc}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface WelcomeShellProps {
  children: ReactNode;
}

/** Общая оболочка welcome-прототипов: бренд, контент, CTA. */
export function WelcomeShell({ children }: WelcomeShellProps) {
  return (
    <div
      data-theme="wax"
      className="day-bg flex min-h-screen w-full flex-col items-center justify-center px-5 py-14"
    >
      <div className="flex w-full max-w-md flex-col items-center">
        <div className="animate-riseIn flex flex-col items-center text-center">
          <Mark size={56} />
          <h1 className="mt-4 font-display text-[2.5rem] leading-none tracking-tight text-ink">
            Tonika
          </h1>
          <p className="mt-2.5 max-w-[22rem] text-balance text-center text-[15px] leading-relaxed text-muted">
            Всё для прославления — в одном месте
          </p>
        </div>

        {children}

        <div className="mt-8 w-full">
          <button
            type="button"
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
          >
            <TelegramPlane width={18} height={18} />
            Войти через Telegram
          </button>
          <p className="mt-3 text-center text-[12px] text-muted">
            Нажимая «Войти», вы соглашаетесь с{" "}
            <span className="underline decoration-muted/50 underline-offset-2">условиями</span>
          </p>
        </div>

        <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-muted/50">
          Пока только через Telegram
        </p>
      </div>
    </div>
  );
}
