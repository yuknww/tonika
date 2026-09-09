import { BottomBar, ChevronGo, Eyebrow, SideRail } from "@/design/ui";
import { Users } from "@/design/icons";

interface TeamItem {
  id: number;
  initial: string;
  avatarCls: string;
  name: string;
  instrument: string;
  accessLevel: "лидер" | "участник";
  members: number;
  nextEvent: string;
}

const TEAMS: TeamItem[] = [
  {
    id: 1,
    initial: "О",
    avatarCls: "bg-ink text-paper",
    name: "Основная церковь",
    instrument: "Барабаны",
    accessLevel: "лидер",
    members: 12,
    nextEvent: "Вс 11:00",
  },
  {
    id: 2,
    initial: "М",
    avatarCls: "bg-ember text-onAccent",
    name: "Молодёжная группа",
    instrument: "Клавиши",
    accessLevel: "участник",
    members: 8,
    nextEvent: "Пт 18:45",
  },
  {
    id: 3,
    initial: "А",
    avatarCls: "bg-claret text-paper",
    name: "Акустическая сцена",
    instrument: "Вокал",
    accessLevel: "лидер",
    members: 5,
    nextEvent: "Чт 19:00",
  },
  {
    id: 4,
    initial: "Д",
    avatarCls: "bg-sage text-white",
    name: "Детское служение",
    instrument: "Гитара",
    accessLevel: "участник",
    members: 6,
    nextEvent: "Вс 10:00",
  },
];

export function Teams() {
  return (
    <div data-theme="wax" className="day-bg flex min-h-screen w-full">
      <SideRail />
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <main className="flex-1 px-5 pb-28 pt-7 md:px-8 md:pb-12 lg:px-10">
          {/* Шапка */}
          <header className="animate-riseIn">
            <Eyebrow>4 команды</Eyebrow>
            <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Мои команды</h1>
            <p className="mt-1.5 text-[15px] text-muted">
              Один аккаунт — разные служения и роли
            </p>
          </header>

          {/* Список команд */}
          <section className="animate-riseIn mt-6 grid gap-4 md:grid-cols-2">
            {TEAMS.map((team) => (
              <button
                key={team.id}
                className="flex w-full items-center gap-4 rounded-3xl border border-line bg-card p-4 text-left shadow-warm transition hover:-translate-y-0.5 hover:shadow-warmLg active:scale-[0.98]"
              >
                {/* Цветной аватар команды */}
                <span
                  className={`grid h-12 w-12 shrink-0 place-items-center rounded-full font-display text-xl leading-none ${team.avatarCls}`}
                >
                  {team.initial}
                </span>

                {/* Основной контент */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold text-ink">{team.name}</p>
                    {team.accessLevel === "лидер" && (
                      <span className="shrink-0 rounded-full bg-emberSoft px-2 py-0.5 text-[12px] font-semibold text-emberStrong">
                        лидер
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {team.instrument} · {team.accessLevel}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1 text-[12px] text-muted">
                      <Users width={13} height={13} />
                      {team.members} участников
                    </span>
                    <span className="font-mono text-[12px] text-inkSoft">
                      ближайшее: {team.nextEvent}
                    </span>
                  </div>
                </div>

                <ChevronGo />
              </button>
            ))}
          </section>

          {/* CTA — создать ещё команду */}
          <div className="mt-8 pb-10 md:flex md:justify-start">
            <button className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ink px-5 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] md:w-auto md:px-8">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.7}
                strokeLinecap="round"
                strokeLinejoin="round"
                width={18}
                height={18}
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              Создать ещё команду
            </button>
          </div>
        </main>

        <BottomBar />
      </div>
    </div>
  );
}
