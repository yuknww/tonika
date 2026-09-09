import { useState } from "react";

import { Calendar, ChevronRight } from "@/design/icons";
import { BottomBar, ChevronGo, Eyebrow, SideRail } from "@/design/ui";

// ─── Типы ───────────────────────────────────────────────────────────────────

type EventType = "service" | "rehearsal";
type DateTone = "ink" | "ember" | "claret";

interface ServiceEvent {
  id: string;
  day: string;
  date: string;
  month: string;
  title: string;
  time: string;
  team: string;
  role: string;
  type: EventType;
  tone: DateTone;
}

type FilterTab = "all" | "mine" | "rehearsals";

// ─── Мок-данные ─────────────────────────────────────────────────────────────

const EVENTS: ServiceEvent[] = [
  {
    id: "e1",
    day: "Чт",
    date: "19",
    month: "Июн",
    title: "Репетиция молодёжи",
    time: "19:00",
    team: "Молодёжная",
    role: "Клавиши",
    type: "rehearsal",
    tone: "ember",
  },
  {
    id: "e2",
    day: "Вс",
    date: "22",
    month: "Июн",
    title: "Основное богослужение",
    time: "11:00",
    team: "Основная",
    role: "Барабаны",
    type: "service",
    tone: "ink",
  },
  {
    id: "e3",
    day: "Вс",
    date: "22",
    month: "Июн",
    title: "Вечернее богослужение",
    time: "18:30",
    team: "Акустический состав",
    role: "Вокал 2",
    type: "service",
    tone: "ink",
  },
  {
    id: "e4",
    day: "Ср",
    date: "25",
    month: "Июн",
    title: "Репетиция основного состава",
    time: "19:30",
    team: "Основная",
    role: "Барабаны",
    type: "rehearsal",
    tone: "ember",
  },
  {
    id: "e5",
    day: "Вс",
    date: "29",
    month: "Июн",
    title: "Основное богослужение",
    time: "11:00",
    team: "Основная",
    role: "Барабаны",
    type: "service",
    tone: "ink",
  },
  {
    id: "e6",
    day: "Пт",
    date: "4",
    month: "Июл",
    title: "Вечер хвалы",
    time: "19:00",
    team: "Молодёжная",
    role: "Клавиши",
    type: "service",
    tone: "claret",
  },
];

interface EventGroup {
  label: string;
  events: ServiceEvent[];
}

const GROUPS: EventGroup[] = [
  {
    label: "Эта неделя",
    events: EVENTS.filter((e) => ["e1", "e2", "e3"].includes(e.id)),
  },
  {
    label: "Следующая неделя",
    events: EVENTS.filter((e) => ["e4", "e5", "e6"].includes(e.id)),
  },
];

// ─── Вспомогательные компоненты ──────────────────────────────────────────────

function TypeBadge({ type }: { type: EventType }) {
  if (type === "service") {
    return (
      <span className="shrink-0 rounded-full bg-emberSoft px-2.5 py-0.5 text-[11px] font-semibold text-emberStrong">
        служение
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-sageSoft px-2.5 py-0.5 text-[11px] font-semibold text-[#42562f]">
      репетиция
    </span>
  );
}

function DateTile({ day, date, tone }: { day: string; date: string; tone: DateTone }) {
  const cls =
    tone === "ink"
      ? "bg-ink text-paper"
      : tone === "claret"
        ? "bg-claretSoft text-claret"
        : "bg-emberSoft text-emberStrong";
  return (
    <div
      className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-display leading-none ${cls}`}
    >
      <span className="font-sans text-[11px] font-semibold uppercase">{day}</span>
      <span className="text-xl">{date}</span>
    </div>
  );
}

// Иконка «+» для кнопки создания служения
function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={17}
      height={17}
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function EventCard({ event }: { event: ServiceEvent }) {
  return (
    <button className="flex w-full items-center gap-3.5 rounded-3xl border border-line bg-card p-3.5 text-left shadow-warm transition hover:-translate-y-0.5 hover:shadow-warmLg active:scale-[0.98]">
      <DateTile day={event.day} date={event.date} tone={event.tone} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-semibold text-ink">{event.title}</p>
          <TypeBadge type={event.type} />
        </div>
        <p className="mt-0.5 font-mono text-[12px] text-emberStrong">{event.time}</p>
        <p className="truncate text-[13px] text-muted">
          {event.team} · {event.role}
        </p>
      </div>

      <ChevronGo />
    </button>
  );
}

// ─── Главный экран ───────────────────────────────────────────────────────────

const TABS: { id: FilterTab; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "mine", label: "Мои" },
  { id: "rehearsals", label: "Репетиции" },
];

function filterEvents(events: ServiceEvent[], tab: FilterTab): ServiceEvent[] {
  if (tab === "mine") return events.filter((e) => e.role !== "");
  if (tab === "rehearsals") return events.filter((e) => e.type === "rehearsal");
  return events;
}

export function Services() {
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  const filteredGroups: EventGroup[] = GROUPS.map((g) => ({
    label: g.label,
    events: filterEvents(g.events, activeTab),
  })).filter((g) => g.events.length > 0);

  return (
    <div className="day-bg flex min-h-screen w-full">
      <SideRail />
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <main className="flex-1 px-5 pb-28 pt-7 md:px-8 md:pb-12 lg:px-10">

          {/* Шапка */}
          <header className="animate-riseIn flex items-start justify-between gap-3">
            <div>
              <Eyebrow>Июнь 2026</Eyebrow>
              <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Служения</h1>
              <p className="mt-0.5 text-[13px] text-muted">Все даты и репетиции</p>
            </div>
            <button className="mt-1 flex shrink-0 items-center gap-2 rounded-2xl bg-ink px-4 py-2.5 text-[13px] font-semibold text-paper shadow-warm transition active:scale-[0.98]">
              <PlusIcon />
              <span className="hidden sm:inline">Создать служение</span>
            </button>
          </header>

          {/* Фильтр-табы */}
          <div className="mt-5 flex items-center gap-2">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition active:scale-95 ${
                  activeTab === tab.id
                    ? "bg-ink text-paper"
                    : "text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button className="ml-auto grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95">
              <Calendar width={17} height={17} />
            </button>
          </div>

          {/* Группированный список */}
          {filteredGroups.length === 0 ? (
            <div className="mt-16 flex flex-col items-center gap-3 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-emberSoft text-emberStrong">
                <ChevronRight width={24} height={24} />
              </span>
              <p className="font-semibold text-ink">Нет служений</p>
              <p className="text-[13px] text-muted">Попробуй другой фильтр</p>
            </div>
          ) : (
            <div className="mt-7 pb-8">
              {filteredGroups.map((group) => (
                <section key={group.label} className="animate-riseIn">
                  {/* Заголовок группы */}
                  <div className="mb-3 flex items-center gap-3">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                      {group.label}
                    </span>
                    <span className="h-px flex-1 bg-lineSoft" />
                    <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[11px] font-bold text-emberStrong">
                      {group.events.length}
                    </span>
                  </div>

                  {/* Карточки — одна колонка на мобиле, две на lg */}
                  <div className="mb-7 grid gap-2.5 lg:grid-cols-2">
                    {group.events.map((event) => (
                      <EventCard key={event.id} event={event} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </main>
        <BottomBar />
      </div>
    </div>
  );
}
