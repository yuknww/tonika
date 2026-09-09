import type { ReactNode } from "react";

import { Bell, Drum, Users } from "@/design/icons";
import { BottomBar, ChevronGo, Eyebrow, SideRail } from "@/design/ui";

// Inline SVGs для иконок, отсутствующих в icons.tsx

function MonitorIcon() {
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
    >
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  );
}

function StorageIcon() {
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
    >
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </svg>
  );
}

function TelegramIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={13}
      height={13}
    >
      <path d="M22 2L11 13M22 2L15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

type SettingRow = {
  icon: ReactNode;
  label: string;
  value?: string;
};

const SETTINGS: SettingRow[] = [
  { icon: <Drum width={20} height={20} />, label: "Мои инструменты", value: "Барабаны, Клавиши" },
  { icon: <Bell width={20} height={20} />, label: "Уведомления" },
  { icon: <MonitorIcon />, label: "Внешний вид live mode", value: "Тёмный" },
  { icon: <Users width={20} height={20} />, label: "Команды и роли" },
  { icon: <StorageIcon />, label: "Файлы и хранилище", value: "120 МБ из 1 ГБ" },
];

export function Profile() {
  return (
    <div data-theme="wax" className="day-bg flex min-h-screen w-full">
      <SideRail />
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <main className="flex-1 px-5 pb-28 pt-7 md:px-8 md:pb-12 lg:px-10">
          {/* Шапка */}
          <header className="animate-riseIn">
            <h1 className="font-display text-3xl text-ink md:text-4xl">Профиль</h1>
            <p className="mt-1 text-[15px] text-muted">Аккаунт и настройки</p>
          </header>

          {/* Карточка пользователя */}
          <section className="animate-riseIn mt-7 rounded-4xl border border-line bg-card p-5 shadow-warm">
            <div className="flex items-center gap-4">
              {/* Аватар с инициалом */}
              <div className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-full bg-ink font-display text-[2rem] leading-none text-paper shadow-warm">
                Т
              </div>

              <div className="min-w-0 flex-1">
                <p className="font-display text-2xl text-ink">Тима</p>
                <p className="mt-0.5 truncate text-[13px] text-muted">
                  @timofey · tonika@example.com
                </p>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sageSoft px-2.5 py-1 text-[12px] font-semibold text-[#42562f]">
                  <TelegramIcon />
                  Telegram подключён
                </span>
              </div>
            </div>
          </section>

          {/* Настройки */}
          <section className="animate-riseIn mt-7 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
            <div className="px-5 pb-2 pt-4">
              <Eyebrow>Настройки</Eyebrow>
            </div>

            {SETTINGS.map((row, i) => (
              <button
                key={row.label}
                className={`flex w-full items-center gap-4 p-4 text-left transition hover:bg-paper active:scale-[0.98] ${
                  i !== SETTINGS.length - 1 ? "border-b border-lineSoft" : ""
                }`}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-paper text-inkSoft">
                  {row.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{row.label}</p>
                  {row.value !== undefined && (
                    <p className="truncate text-[13px] text-muted">{row.value}</p>
                  )}
                </div>
                <ChevronGo />
              </button>
            ))}
          </section>

          {/* Pro-карточка */}
          <section className="animate-riseIn mt-7 rounded-4xl bg-ink p-5 shadow-warm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-xl text-paper">Tonika Pro</p>
                <p className="mt-1 max-w-[240px] text-[13px] leading-snug text-paper/70">
                  Больше команд и live mode без лимитов
                </p>
              </div>
              {/* Декоративный знак */}
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 font-display text-2xl text-paper">
                1
              </div>
            </div>
            <button className="mt-5 flex items-center justify-center rounded-2xl bg-ember px-5 py-3 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98]">
              Подробнее
            </button>
          </section>

          {/* Выйти */}
          <div className="mt-7 pb-8 flex justify-center">
            <button className="text-[15px] font-semibold text-claret transition active:scale-95">
              Выйти
            </button>
          </div>
        </main>

        <BottomBar />
      </div>
    </div>
  );
}
