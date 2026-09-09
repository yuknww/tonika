import { ArrowLeft, Drum, Scroll, TextSize } from "@/design/icons";

// Строка лирики с аккордами над словами (ChordPro-стиль).
function Line({ chords, text }: { chords: { c: string; at: number }[]; text: string }) {
  return (
    <div className="relative mb-5">
      <div className="relative h-5 font-mono text-[15px] font-bold text-chord">
        {chords.map((ch, i) => (
          <span key={i} className="absolute" style={{ left: `${ch.at}ch` }}>
            {ch.c}
          </span>
        ))}
      </div>
      <p className="font-display text-[1.9rem] leading-[1.15] text-stageText">{text}</p>
    </div>
  );
}

const STRUCTURE = ["Куплет 1", "Куплет 2", "Припев", "Бридж", "Припев ×2"];

export function Live() {
  return (
    <div className="grain flex min-h-screen w-full flex-col bg-stage text-stageText">
      {/* Верхняя панель */}
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-stageLine bg-stage/85 px-4 py-3 backdrop-blur md:px-8">
        <button className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-stageText">
          <ArrowLeft width={18} height={18} />
        </button>
        <div className="flex-1">
          <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
            1 из 5 · следующая: Океаны
          </p>
          <h1 className="font-display text-xl leading-none">Бог так благ</h1>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-glow">
          <Drum width={14} height={14} /> Барабаны
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-4xl flex-1 gap-8 px-5 py-6 md:px-8">
        {/* Текст и аккорды */}
        <main className="min-w-0 flex-1">
          <div className="mb-5 flex items-center gap-3">
            <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-sm font-bold text-chord">
              G
            </span>
            <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
              72 BPM · 4/4
            </span>
          </div>

          <p className="mb-3 font-mono text-[12px] uppercase tracking-[0.2em] text-glow">
            Куплет 1
          </p>
          <Line
            chords={[
              { c: "G", at: 0 },
              { c: "Em", at: 14 },
            ]}
            text="Бог так благ, Он верен всегда"
          />
          <Line
            chords={[
              { c: "C", at: 0 },
              { c: "D", at: 12 },
            ]}
            text="Милость Его не кончается"
          />

          <p className="mb-3 mt-7 font-mono text-[12px] uppercase tracking-[0.2em] text-glow">
            Припев
          </p>
          <Line
            chords={[
              { c: "G", at: 0 },
              { c: "D", at: 6 },
              { c: "Em", at: 12 },
              { c: "C", at: 18 },
            ]}
            text="Слава, слава Тебе"
          />

          {/* Подсказка для роли */}
          <div className="mt-7 rounded-3xl border border-glow/30 bg-glow/10 p-4">
            <p className="inline-flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.14em] text-glow">
              <Drum width={14} height={14} /> Подсказка для барабанщика
            </p>
            <p className="mt-2 text-[15px] leading-relaxed text-stageText/90">
              Вступление 4 такта. На второй припев — открытый хай-хэт, после бриджа сразу drop, без
              длинного проигрыша.
            </p>
          </div>
        </main>

        {/* Структура песни — на планшете/desktop */}
        <aside className="hidden w-44 shrink-0 lg:block">
          <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
            Структура
          </p>
          <ul className="mt-3 space-y-1.5">
            {STRUCTURE.map((p, i) => (
              <li
                key={p}
                className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                  i === 1 ? "bg-glow/15 text-glow" : "text-stageDim"
                }`}
              >
                {p}
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {/* Нижний док управления */}
      <footer className="sticky bottom-0 border-t border-stageLine bg-stage/90 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-4xl items-center gap-3">
          {/* Транспонирование */}
          <div className="flex items-center gap-1 rounded-full bg-white/10 p-1">
            <button className="grid h-9 w-9 place-items-center rounded-full font-mono text-lg text-stageText">
              −
            </button>
            <span className="w-8 text-center font-mono text-sm font-bold text-chord">G</span>
            <button className="grid h-9 w-9 place-items-center rounded-full font-mono text-lg text-stageText">
              +
            </button>
          </div>

          <button className="flex flex-1 items-center justify-center gap-2 rounded-full bg-ember px-4 py-3 text-[15px] font-semibold text-onAccent shadow-glow">
            <Scroll width={17} height={17} /> Автоскролл
          </button>

          <button className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-stageText">
            <TextSize width={19} height={19} />
          </button>
        </div>
      </footer>
    </div>
  );
}
