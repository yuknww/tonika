import { useState } from "react";
import type { ComponentType, SVGProps } from "react";

import { ArrowLeft, Clock, Drum, Keys, Play } from "@/design/icons";
import { BottomBar, ChevronGo, Eyebrow, RoleChip, SideRail } from "@/design/ui";

// ─── Встроенные SVG-иконки (отсутствующие в icons.tsx) ───────────────────────

type IconProps = SVGProps<SVGSVGElement>;

function BassSvg(props: IconProps) {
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
      {/* Корпус */}
      <path d="M7 18.5a5 3.5 0 1 0 10 0 5 3.5 0 0 0-10 0z" />
      {/* Гриф */}
      <line x1="12" y1="15" x2="12" y2="5.5" />
      {/* Голова */}
      <path d="M10 5.5h4" />
      {/* Колки */}
      <line x1="10" y1="5.5" x2="9" y2="3.5" />
      <line x1="14" y1="5.5" x2="15" y2="3.5" />
      {/* Дека */}
      <circle cx="12" cy="18.5" r="1.5" />
    </svg>
  );
}

function ExternalLinkSvg(props: IconProps) {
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
      {...props}
    >
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15,3 21,3 21,9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

// ─── Строка лирики с аккордами (светлая версия — день) ───────────────────────
// Воспроизводит паттерн Live.tsx: аккорды абсолютно позиционированы над текстом.

function Line({
  chords,
  text,
}: {
  chords: { c: string; at: number }[];
  text: string;
}) {
  return (
    <div className="relative mb-4">
      <div className="relative h-5 font-mono text-[13px] font-bold text-ember">
        {chords.map((ch, i) => (
          <span key={i} className="absolute" style={{ left: `${ch.at}ch` }}>
            {ch.c}
          </span>
        ))}
      </div>
      <p className="font-display text-[1.4rem] leading-[1.25] text-ink">{text}</p>
    </div>
  );
}

// ─── Данные ──────────────────────────────────────────────────────────────────

const CHROMATIC = [
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
] as const;

type MaterialStatus = "done" | "look";
type IconComponent = ComponentType<IconProps>;

type MaterialItem = {
  Icon: IconComponent;
  label: string;
  hint: string;
  status: MaterialStatus;
};

const MATERIALS: MaterialItem[] = [
  { Icon: Drum,    label: "Барабаны", hint: "готово",      status: "done" },
  { Icon: BassSvg, label: "Бас",      hint: "готово",      status: "done" },
  { Icon: Keys,    label: "Клавиши",  hint: "посмотреть",  status: "look" },
];

const VERSE1: { c: string; at: number }[][] = [
  [{ c: "G", at: 0 }, { c: "Em", at: 14 }],
  [{ c: "C", at: 0 }, { c: "D", at: 12 }],
  [{ c: "G", at: 0 }, { c: "Em", at: 9 }],
  [{ c: "C", at: 0 }, { c: "D", at: 10 }],
];
const VERSE1_LINES = [
  "Бог так благ, Он верен всегда",
  "Милость Его не кончается",
  "Ты — моя сила, щит и Господь",
  "Слава Тебе вовек",
];

const CHORUS: { c: string; at: number }[][] = [
  [{ c: "G", at: 0 }, { c: "D", at: 7 }, { c: "Em", at: 14 }, { c: "C", at: 21 }],
  [{ c: "G", at: 0 }, { c: "D", at: 8 }, { c: "Em", at: 16 }],
  [{ c: "Am", at: 0 }, { c: "D", at: 10 }],
  [{ c: "G", at: 0 }],
];
const CHORUS_LINES = [
  "Слава, слава Тебе",
  "Ты достоин всех хвал",
  "Имя Твоё свято",
  "Бог всей земли",
];

const BRIDGE: { c: string; at: number }[][] = [
  [{ c: "Em", at: 0 }, { c: "C", at: 9 }],
  [{ c: "G", at: 0 }, { c: "D", at: 8 }],
];
const BRIDGE_LINES = [
  "Нет слов, чтоб описать",
  "Любовь и благодать",
];

// ─── Компонент экрана ─────────────────────────────────────────────────────────

export function Song() {
  const [keyIdx, setKeyIdx] = useState<number>(7); // G
  const currentKey = CHROMATIC[keyIdx];

  const transpose = (dir: 1 | -1) => {
    setKeyIdx((i) => (i + dir + CHROMATIC.length) % CHROMATIC.length);
  };

  return (
    <div className="flex min-h-screen w-full">
      <SideRail />

      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <main className="flex-1 px-5 pb-28 pt-7 md:px-8 md:pb-12 lg:px-10">

          {/* ── Шапка ────────────────────────────────────────────────────── */}
          <header className="animate-riseIn flex items-start gap-3">
            <button className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95 md:hidden">
              <ArrowLeft width={18} height={18} />
            </button>

            <div className="min-w-0 flex-1">
              <Eyebrow>Библиотека · хвала</Eyebrow>
              <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">
                Бог так благ
              </h1>
              <p className="mt-1 font-mono text-[12px] uppercase tracking-[0.12em] text-muted">
                Оригинал: Bethel · 72 BPM · 4/4
              </p>
              <a
                href="#"
                className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[12px] text-ember transition hover:text-emberStrong active:scale-95"
              >
                Открыть оригинал
                <ExternalLinkSvg />
              </a>
            </div>
          </header>

          {/* ── Мета-чипы: тональность + теги ────────────────────────────── */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-ink px-3 py-1.5 font-mono text-[13px] font-bold text-paper shadow-warm">
              {currentKey}
            </span>
            <RoleChip>хвала</RoleChip>
            <RoleChip>быстрая</RoleChip>
          </div>

          {/* ── Основная сетка (1 кол. → 2 кол. на lg) ───────────────────── */}
          <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.5fr] lg:items-start">

            {/* ── Левая колонка: тональность и материалы ─────────────────── */}
            <section className="animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm">
              <h2 className="font-display text-xl text-ink">
                Тональность и материалы
              </h2>

              {/* Транспонирование */}
              <div className="mt-4">
                <p className="mb-2 text-[12px] font-semibold text-muted">
                  Транспонирование
                </p>
                <div className="flex w-fit items-center gap-1 rounded-full border border-line bg-paper p-1">
                  <button
                    onClick={() => transpose(-1)}
                    className="grid h-9 w-9 place-items-center rounded-full font-mono text-lg text-inkSoft transition hover:bg-ink/5 active:scale-95"
                  >
                    −
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-bold text-ink">
                    {currentKey}
                  </span>
                  <button
                    onClick={() => transpose(1)}
                    className="grid h-9 w-9 place-items-center rounded-full font-mono text-lg text-inkSoft transition hover:bg-ink/5 active:scale-95"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Материалы по инструментам */}
              <div className="mt-5 overflow-hidden rounded-3xl border border-line">
                {MATERIALS.map((m, i) => {
                  const isLast = i === MATERIALS.length - 1;
                  return (
                    <button
                      key={m.label}
                      className={`flex w-full items-center gap-3 p-3.5 text-left transition hover:bg-paper active:scale-[0.98] ${
                        isLast ? "" : "border-b border-lineSoft"
                      }`}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper text-inkSoft">
                        <m.Icon width={18} height={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">{m.label}</p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                          m.status === "done"
                            ? "bg-sageSoft text-[#42562f]"
                            : "bg-emberSoft text-emberStrong"
                        }`}
                      >
                        {m.hint}
                      </span>
                      <ChevronGo />
                    </button>
                  );
                })}
              </div>
            </section>

            {/* ── Правая колонка: листок текста и аккордов ───────────────── */}
            <section className="animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm md:p-6">
              <h2 className="mb-5 font-display text-xl text-ink">
                Текст и аккорды
              </h2>

              {/* Куплет 1 */}
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-ember">
                Куплет 1
              </p>
              {VERSE1_LINES.map((text, i) => (
                <Line key={i} chords={VERSE1[i] ?? []} text={text} />
              ))}

              {/* Припев */}
              <p className="mb-3 mt-7 font-mono text-[11px] uppercase tracking-[0.22em] text-ember">
                Припев
              </p>
              {CHORUS_LINES.map((text, i) => (
                <Line key={i} chords={CHORUS[i] ?? []} text={text} />
              ))}

              {/* Бридж */}
              <p className="mb-3 mt-7 font-mono text-[11px] uppercase tracking-[0.22em] text-ember">
                Бридж
              </p>
              {BRIDGE_LINES.map((text, i) => (
                <Line key={i} chords={BRIDGE[i] ?? []} text={text} />
              ))}
            </section>
          </div>

          {/* ── Нижний CTA ───────────────────────────────────────────────── */}
          <div className="mt-7 pb-8">
            <button className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]">
              <Play width={17} height={17} />
              Открыть режим служения
            </button>
            <p className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-[12px] text-muted">
              <Clock width={13} height={13} />
              кэшируется офлайн
            </p>
          </div>

        </main>
        <BottomBar />
      </div>
    </div>
  );
}
