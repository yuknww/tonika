import type { ReactNode } from "react";

import { Check, ChevronRight, Home, Music, User, Users } from "@/design/icons";

// Фирменный знак: засечная «T» в круге — та же буква, что на иконках приложения (public/favicon.svg).
export function Mark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-ink text-paper shadow-warm"
      style={{ width: size, height: size }}
    >
      <span className="font-display leading-none" style={{ fontSize: size * 0.5 }}>
        T
      </span>
    </span>
  );
}

type Status = "going" | "no" | "maybe" | "pending";
type StatusPillVariant = "light" | "stage";

const STATUS_MAP: Record<
  Status,
  Record<StatusPillVariant, { label: string; cls: string; dot: string }>
> = {
  going: {
    light: { label: "Буду", cls: "bg-sageSoft text-[#42562f]", dot: "bg-sage" },
    stage: { label: "Буду", cls: "bg-sage/25 text-[#a8d48a]", dot: "bg-sage" },
  },
  no: {
    light: { label: "Не могу", cls: "bg-claretSoft text-claret", dot: "bg-claret" },
    stage: { label: "Не могу", cls: "bg-claret/25 text-claretSoft", dot: "bg-claret" },
  },
  maybe: {
    light: { label: "Под вопросом", cls: "bg-emberSoft text-emberStrong", dot: "bg-ember" },
    stage: { label: "Под вопросом", cls: "bg-glow/20 text-glow", dot: "bg-glow" },
  },
  pending: {
    light: { label: "Нет ответа", cls: "bg-paper text-muted border border-line", dot: "bg-muted" },
    stage: { label: "Нет ответа", cls: "bg-white/10 text-stageDim", dot: "bg-stageDim" },
  },
};

export function StatusPill({
  status,
  withCheck,
  variant = "light",
}: {
  status: Status;
  withCheck?: boolean;
  variant?: StatusPillVariant;
}) {
  const s = STATUS_MAP[status][variant];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${s.cls}`}
    >
      {withCheck && status === "going" ? (
        <Check width={13} height={13} strokeWidth={2.6} />
      ) : (
        <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      )}
      {s.label}
    </span>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
      {children}
    </span>
  );
}

// Цветной «жетон» инструмента/роли.
export function RoleChip({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
        muted ? "bg-ink/[0.03] text-muted" : "bg-ink/5 text-inkSoft"
      }`}
    >
      {children}
    </span>
  );
}

const NAV = [
  { label: "Главная", Icon: Home, active: true },
  { label: "Служения", Icon: Music, active: false },
  { label: "Команды", Icon: Users, active: false },
  { label: "Профиль", Icon: User, active: false },
];

// Нижняя навигация (телефон).
export function BottomBar() {
  // В режиме скриншота (?shot) прячем плавающую навигацию, чтобы fullPage-кадр был чистым.
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("shot")) {
    return null;
  }
  return (
    <nav className="pointer-events-none sticky bottom-0 z-20 mt-auto px-4 pb-4 md:hidden">
      <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-between rounded-full border border-line bg-card/90 px-2 py-1.5 shadow-warm backdrop-blur">
        {NAV.map(({ label, Icon, active }) => (
          <button
            key={label}
            className={`flex flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-medium transition ${
              active ? "text-ink" : "text-muted"
            }`}
          >
            <span
              className={`grid h-9 w-9 place-items-center rounded-full transition ${
                active ? "bg-ember text-onAccent shadow-warm" : ""
              }`}
            >
              <Icon width={19} height={19} />
            </span>
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

// Боковая навигация (планшет/desktop).
export function SideRail() {
  return (
    <aside className="sticky top-0 hidden h-screen w-[88px] shrink-0 flex-col items-center gap-2 border-r border-line bg-card/60 py-6 md:flex lg:w-[220px] lg:items-stretch lg:px-4">
      <div className="mb-6 flex items-center gap-2 px-1 lg:px-2">
        <Mark size={36} />
        <span className="hidden font-display text-xl text-ink lg:block">Tonika</span>
      </div>
      {NAV.map(({ label, Icon, active }) => (
        <button
          key={label}
          className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-semibold transition lg:px-3 ${
            active
              ? "bg-ember text-onAccent shadow-warm"
              : "text-muted hover:bg-ink/5 hover:text-ink"
          }`}
        >
          <Icon width={20} height={20} />
          <span className="hidden lg:block">{label}</span>
        </button>
      ))}
      <div className="mt-auto hidden rounded-2xl bg-ink p-4 text-paper lg:block">
        <p className="font-display text-lg leading-tight">Pro</p>
        <p className="mt-1 text-[12px] text-paper/70">Больше команд и live mode без лимитов</p>
      </div>
    </aside>
  );
}

export function ChevronGo() {
  return <ChevronRight className="text-muted" width={18} height={18} />;
}
