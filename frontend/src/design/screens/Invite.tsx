import { Check, Keys, Music, Play, User, Users } from "@/design/icons";
import { Eyebrow, Mark, RoleChip } from "@/design/ui";

// Иконка «конверт / приглашение» — отсутствует в icons.tsx, инлайн SVG.
function MailOpen(props: React.SVGProps<SVGSVGElement>) {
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
      {...props}
    >
      <path d="M3 9.5 12 4l9 5.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5Z" />
      <path d="M3 9.5 12 15l9-5.5" />
    </svg>
  );
}

const PERKS = [
  { Icon: Music, text: "Сет-листы и расписание служений" },
  { Icon: Users, text: "Состав команды и общий чат" },
  { Icon: Play, text: "Live-режим прямо во время служения" },
] as const;

export function Invite() {
  return (
    <div className="day-bg flex min-h-screen w-full flex-col items-center px-5 py-10 pb-16">
      <div className="flex w-full max-w-md flex-col items-center gap-7">
        {/* Фирменный знак */}
        <div className="animate-riseIn flex flex-col items-center gap-3">
          <Mark size={40} />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
            Tonika
          </span>
        </div>

        {/* Карточка приглашения */}
        <section className="animate-riseIn w-full rounded-4xl border border-line bg-card p-5 shadow-warm">
          {/* Надзаголовок */}
          <div className="flex items-center gap-2">
            <MailOpen width={15} height={15} className="text-ember" />
            <Eyebrow>Вас пригласили</Eyebrow>
          </div>

          {/* Идентичность команды */}
          <div className="mt-5 flex items-center gap-4">
            {/* Круглый аватар команды */}
            <div className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full bg-ink text-paper shadow-warm">
              <span className="font-display text-[1.6rem] leading-none">О</span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl leading-tight text-ink">
                Основная команда
              </h2>
              <p className="mt-0.5 truncate text-[13px] text-muted">
                Церковь на Мире · 12 участников
              </p>
            </div>
          </div>

          {/* Разделитель */}
          <div className="mt-5 border-t border-lineSoft" />

          {/* Кто пригласил */}
          <div className="mt-4 flex items-center gap-3">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emberSoft text-emberStrong">
              <User width={15} height={15} />
            </div>
            <p className="text-[13px] text-muted">
              Пригласил:{" "}
              <span className="font-semibold text-inkSoft">Андрей</span>{" "}
              <span className="rounded-full bg-ink/5 px-1.5 py-0.5 text-[11px] font-semibold text-inkSoft">
                лидер
              </span>
            </p>
          </div>

          {/* Роль */}
          <div className="mt-4 rounded-3xl bg-paper p-4">
            <Eyebrow>Твоя роль</Eyebrow>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <RoleChip>
                <Keys width={13} height={13} />
                Клавиши
              </RoleChip>
              <RoleChip>
                {/* Иконка вокала — инлайн SVG (Mic есть в icons.tsx, но нельзя менять файл) */}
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
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                </svg>
                Вокал 2
              </RoleChip>
            </div>
          </div>
        </section>

        {/* Основная CTA */}
        <button className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98]">
          <Check width={17} height={17} strokeWidth={2.2} />
          Принять приглашение
        </button>

        {/* Вторичная кнопка */}
        <button className="text-[13px] font-semibold text-muted transition hover:text-inkSoft active:scale-95">
          Это не моя команда
        </button>

        {/* Тёмная полоска — что будет доступно внутри */}
        <section className="animate-riseIn w-full overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage p-5 text-stageText shadow-warmLg">
          <div className="flex items-center gap-2 opacity-70">
            <span className="h-1.5 w-1.5 rounded-full bg-glow" />
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-stageDim">
              После принятия
            </p>
          </div>

          <ul className="mt-4 space-y-3">
            {PERKS.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-glow">
                  <Icon width={17} height={17} />
                </span>
                <p className="text-[14px] text-stageText/80">{text}</p>
              </li>
            ))}
          </ul>

          <div className="mt-5 rounded-2xl bg-white/5 px-4 py-3">
            <p className="text-[12px] leading-relaxed text-stageDim">
              Участие в команде бесплатно. Управляет подпиской
              владелец команды.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
