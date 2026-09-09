import { Bell, Calendar, Check, Drum, Play } from "@/design/icons";
import { BottomBar, ChevronGo, Eyebrow, Mark, RoleChip, SideRail } from "@/design/ui";

const WEEK = [
  { day: "Чт", date: "19", title: "Репетиция", time: "19:00", team: "Молодёжная · клавиши", tone: "ember" },
  { day: "Вс", date: "22", title: "Богослужение", time: "11:00", team: "Основная · барабаны", tone: "ink" },
  { day: "Ср", date: "25", title: "Вечер хвалы", time: "19:30", team: "Акустический · вокал 2", tone: "claret" },
];

const LEARN = [
  { title: "Бог так благ", meta: "G · разбор для барабанов", tag: "новое" },
  { title: "Океаны", meta: "D · оригинал + структура", tag: null },
  { title: "Достоин", meta: "A · текст и аккорды", tag: null },
];

const THEMES = ["wax", "claret", "sage"] as const;

function useTheme(): (typeof THEMES)[number] {
  if (typeof window === "undefined") return "wax";
  const t = new URLSearchParams(window.location.search).get("theme");
  return (THEMES as readonly string[]).includes(t ?? "") ? (t as (typeof THEMES)[number]) : "wax";
}

export function Home() {
  const theme = useTheme();
  return (
    <div data-theme={theme} className="day-bg flex min-h-screen w-full">
      <SideRail />
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <main className="flex-1 px-5 pb-28 pt-7 md:px-8 md:pb-12 lg:px-10">
          {/* Шапка */}
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-3 md:hidden">
              <Mark size={40} />
              <div>
                <p className="font-display text-xl leading-none text-ink">Привет, Тима</p>
                <p className="mt-1 text-[13px] text-muted">2 команды · 1 служение сегодня</p>
              </div>
            </div>
            <div className="hidden md:block">
              <Eyebrow>Четверг, 19 июня</Eyebrow>
              <h1 className="mt-1 font-display text-4xl text-ink">Мой день</h1>
            </div>
            <button className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm">
              <Bell width={19} height={19} />
              <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-ember ring-2 ring-card" />
            </button>
          </header>

          <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr] lg:items-start">
            {/* Героическая карточка ближайшего служения — стеклянное «окно». */}
            <section className="animate-riseIn overflow-hidden rounded-4xl bg-card shadow-warmLg">
              <div className="p-6 md:p-7">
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
                    <Drum width={14} height={14} /> Барабаны
                  </RoleChip>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-sage">
                    <Check width={14} height={14} strokeWidth={2.6} />
                    Буду
                  </span>
                </div>
              </div>

              <div className="border-t border-lineSoft bg-paper/70 px-6 py-3.5 md:px-7">
                <button className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]">
                  <Play width={17} height={17} /> Открыть сет-лист
                </button>
              </div>
            </section>

            {/* Что нужно подтвердить */}
            <section className="animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl text-ink">Ждёт ответа</h3>
                <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[12px] font-bold text-emberStrong">
                  2
                </span>
              </div>

              <div className="mt-4 rounded-3xl bg-paper p-4">
                <Eyebrow>Молодёжное служение</Eyebrow>
                <p className="mt-1 font-display text-lg text-ink">Пятница, 18:45</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <RoleChip>Клавиши</RoleChip>
                  <span className="text-[13px] text-muted">саундчек 17:40</span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <button className="rounded-2xl bg-sage py-2.5 text-[13px] font-semibold text-white transition active:scale-95">
                    Буду
                  </button>
                  <button className="rounded-2xl bg-claretSoft py-2.5 text-[13px] font-semibold text-claret transition active:scale-95">
                    Не могу
                  </button>
                  <button className="rounded-2xl bg-emberSoft py-2.5 text-[13px] font-semibold text-emberStrong transition active:scale-95">
                    Под?
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Моя неделя — таймлайн */}
          <section className="mt-7">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl text-ink">Моя неделя</h3>
              <button className="inline-flex items-center gap-1 text-[13px] font-semibold text-emberStrong">
                Календарь <Calendar width={15} height={15} />
              </button>
            </div>

            <div className="mt-4 grid gap-2.5 md:grid-cols-3">
              {WEEK.map((e) => (
                <button
                  key={e.date}
                  className="group flex items-center gap-4 rounded-3xl border border-line bg-card p-3.5 text-left shadow-warm transition hover:-translate-y-0.5 hover:shadow-warmLg md:flex-col md:items-start md:gap-3"
                >
                  <div
                    className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-display leading-none ${
                      e.tone === "ink"
                        ? "bg-ink text-paper"
                        : e.tone === "claret"
                          ? "bg-claretSoft text-claret"
                          : "bg-emberSoft text-emberStrong"
                    }`}
                  >
                    <span className="text-[11px] font-sans font-semibold uppercase">{e.day}</span>
                    <span className="text-xl">{e.date}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{e.title}</p>
                    <p className="truncate text-[13px] text-muted">{e.team}</p>
                    <p className="mt-1 font-mono text-[12px] text-emberStrong">{e.time}</p>
                  </div>
                  <ChevronGo />
                </button>
              ))}
            </div>
          </section>

          {/* Что разобрать */}
          <section className="mt-7 pb-8">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl text-ink">Что разобрать</h3>
              <span className="text-[13px] text-muted">3 песни</span>
            </div>
            <div className="mt-4 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
              {LEARN.map((s, i) => (
                <button
                  key={s.title}
                  className={`flex w-full items-center gap-4 p-4 text-left transition hover:bg-paper ${
                    i !== LEARN.length - 1 ? "border-b border-lineSoft" : ""
                  }`}
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper font-mono text-[15px] font-semibold text-inkSoft">
                    {s.meta.split(" ")[0]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{s.title}</p>
                    <p className="truncate text-[13px] text-muted">
                      {s.meta.split("· ")[1]}
                    </p>
                  </div>
                  {s.tag && (
                    <span className="rounded-full bg-ember px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-onAccent">
                      {s.tag}
                    </span>
                  )}
                  <ChevronGo />
                </button>
              ))}
            </div>
          </section>
        </main>
        <BottomBar />
      </div>
    </div>
  );
}
