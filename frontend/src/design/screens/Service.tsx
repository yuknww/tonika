import { ArrowLeft, Clock, Drum, Keys, Mic, Play, Users } from "@/design/icons";
import { BottomBar, Eyebrow, SideRail, StatusPill } from "@/design/ui";

const SET = [
  { n: 1, title: "Бог так благ", key: "G", note: "вступление 4 такта", min: "4:10" },
  { n: 2, title: "Океаны", key: "D", note: "переход на «Достоин» сразу", min: "6:05" },
  { n: 3, title: "Достоин", key: "A", note: "partial — тихий бас", min: "5:20" },
  { n: 4, title: "Славен наш Господь", key: "E", note: "ключ + модуляция в F", min: "4:45" },
  { n: 5, title: "Свят", key: "C", note: "акапелла финал", min: "3:30" },
];

const TEAM = [
  { name: "Тима", role: "Барабаны", Icon: Drum, status: "going" as const },
  { name: "Аня", role: "Вокал 1", Icon: Mic, status: "going" as const },
  { name: "Марк", role: "Клавиши", Icon: Keys, status: "maybe" as const },
  { name: "Лена", role: "Вокал 2", Icon: Mic, status: "pending" as const },
];

export function Service() {
  return (
    <div className="flex min-h-screen w-full">
      <SideRail />
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <main className="flex-1 px-5 pb-28 pt-7 md:px-8 md:pb-12 lg:px-10">
          <header className="flex items-center gap-3">
            <button className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm md:hidden">
              <ArrowLeft width={18} height={18} />
            </button>
            <div className="flex-1">
              <Eyebrow>Вс · 22 июня · 11:00</Eyebrow>
              <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">
                Основное богослужение
              </h1>
            </div>
          </header>

          <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.5fr] lg:items-start">
            {/* Левая колонка: твоя роль + команда */}
            <div className="grid gap-5">
              <section className="grain overflow-hidden rounded-4xl bg-stage p-6 text-stageText shadow-warmLg">
                <Eyebrow>
                  <span className="text-glow">Твоя роль</span>
                </Eyebrow>
                <div className="mt-3 flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-glow">
                    <Drum width={22} height={22} />
                  </span>
                  <div>
                    <p className="font-display text-2xl leading-none">Барабаны</p>
                    <p className="mt-1 text-[13px] text-stageDim">репетиция 9:40 · сцена слева</p>
                  </div>
                </div>
                <div className="mt-4">
                  <StatusPill status="going" withCheck />
                </div>
              </section>

              <section className="rounded-4xl border border-line bg-card p-5 shadow-warm">
                <div className="flex items-center justify-between">
                  <h3 className="inline-flex items-center gap-2 font-display text-xl text-ink">
                    <Users width={18} height={18} /> Команда
                  </h3>
                  <span className="text-[13px] text-muted">4 из 6</span>
                </div>
                <ul className="mt-3 space-y-1">
                  {TEAM.map((m) => (
                    <li key={m.name} className="flex items-center gap-3 rounded-2xl p-2">
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-paper text-inkSoft">
                        <m.Icon width={17} height={17} />
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-ink">{m.name}</p>
                        <p className="text-[12px] text-muted">{m.role}</p>
                      </div>
                      <StatusPill status={m.status} />
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Правая колонка: сет-лист */}
            <section className="rounded-4xl border border-line bg-card p-5 shadow-warm md:p-6">
              <div className="flex items-end justify-between">
                <div>
                  <h3 className="font-display text-2xl text-ink">Сет-лист</h3>
                  <p className="mt-0.5 text-[13px] text-muted">5 песен · ~24 мин</p>
                </div>
                <span className="font-mono text-[12px] text-muted">порядок · тональность</span>
              </div>

              <ol className="mt-4 space-y-2.5">
                {SET.map((s) => (
                  <li
                    key={s.n}
                    className="group flex items-center gap-4 rounded-3xl bg-paper p-3.5 transition hover:bg-emberSoft/60"
                  >
                    <span className="font-display text-2xl leading-none text-muted/70">
                      {s.n}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">{s.title}</p>
                      <p className="truncate text-[13px] text-muted">{s.note}</p>
                    </div>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink font-mono text-sm font-bold text-paper">
                      {s.key}
                    </span>
                    <span className="hidden w-12 shrink-0 text-right font-mono text-[12px] text-muted sm:block">
                      {s.min}
                    </span>
                  </li>
                ))}
              </ol>

              <button className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.99]">
                <Play width={17} height={17} /> Открыть режим служения
              </button>
              <p className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-[12px] text-muted">
                <Clock width={13} height={13} /> кэшируется офлайн на служении
              </p>
            </section>
          </div>
          <div className="h-8" />
        </main>
        <BottomBar />
      </div>
    </div>
  );
}
