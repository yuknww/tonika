import { useState } from "react";

import { ArrowLeft, Check, Clock } from "@/design/icons";
import { Eyebrow } from "@/design/ui";

type Choice = "going" | "no" | "maybe" | null;

// Нет в icons.tsx — встроенный SVG (currentColor, strokeWidth 1.7)
function XMarkIcon({ width = 20, height = 20 }: { width?: number; height?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={width}
      height={height}
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function HelpCircleIcon({ width = 20, height = 20 }: { width?: number; height?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={width}
      height={height}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" strokeWidth={2.2} />
    </svg>
  );
}

export function Confirm() {
  const [choice, setChoice] = useState<Choice>(null);

  return (
    <div data-theme="wax" className="day-bg flex min-h-screen w-full justify-center">
      <div className="flex w-full max-w-md flex-col px-5 pb-14 pt-7">

        {/* Стрелка назад */}
        <button
          aria-label="Назад"
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95"
        >
          <ArrowLeft width={18} height={18} />
        </button>

        {/* Eyebrow */}
        <div className="mt-8 animate-riseIn">
          <Eyebrow>Тебя зовут</Eyebrow>
        </div>

        {/* Карточка служения — тёмный градиент для акцента */}
        <section className="mt-3 animate-riseIn overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage text-stageText shadow-warmLg">
          <div className="p-6">
            <h2 className="text-balance font-display text-2xl leading-tight">
              Молодёжное служение
            </h2>

            <p className="mt-3 font-mono text-[13px] uppercase tracking-[0.14em] text-stageDim">
              Пятница, 18:45
            </p>

            <p className="mt-1 text-[13px] text-stageDim">
              Команда: Молодёжная
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {/* Роль-чип в стиле сцены (bg-ink/5 из RoleChip невидим на тёмном фоне) */}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-stageText">
                Клавиши
              </span>
              <span className="font-mono text-[12px] text-stageDim">
                Репетиция 17:40
              </span>
            </div>
          </div>
        </section>

        {/* Кнопки выбора — крупные, в стопку */}
        <div className="mt-7 animate-riseIn flex flex-col gap-3">
          {/* Буду */}
          <button
            onClick={() => setChoice("going")}
            className={[
              "flex w-full items-center gap-3.5 rounded-3xl bg-sage px-5 py-4 text-left text-[15px] font-semibold text-white transition active:scale-[0.98]",
              choice === "going"
                ? "ring-2 ring-sage ring-offset-2 ring-offset-paper"
                : "shadow-warm",
            ].join(" ")}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/25">
              <Check width={18} height={18} />
            </span>
            Буду
          </button>

          {/* Не могу */}
          <button
            onClick={() => setChoice("no")}
            className={[
              "flex w-full items-center gap-3.5 rounded-3xl bg-claretSoft px-5 py-4 text-left text-[15px] font-semibold text-claret transition active:scale-[0.98]",
              choice === "no"
                ? "ring-2 ring-claret ring-offset-2 ring-offset-paper"
                : "",
            ].join(" ")}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-claret/10">
              <XMarkIcon width={18} height={18} />
            </span>
            Не могу
          </button>

          {/* Под вопросом */}
          <button
            onClick={() => setChoice("maybe")}
            className={[
              "flex w-full items-center gap-3.5 rounded-3xl bg-emberSoft px-5 py-4 text-left text-[15px] font-semibold text-emberStrong transition active:scale-[0.98]",
              choice === "maybe"
                ? "ring-2 ring-ember ring-offset-2 ring-offset-paper"
                : "",
            ].join(" ")}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ember/15">
              <HelpCircleIcon width={18} height={18} />
            </span>
            Под вопросом
          </button>
        </div>

        {/* Поле комментария */}
        <div className="mt-7 animate-riseIn">
          <label className="mb-2 block text-[13px] font-semibold text-inkSoft">
            Комментарий
          </label>
          <textarea
            rows={3}
            placeholder="Например: смогу только после 18:00"
            className="w-full resize-none rounded-3xl border border-line bg-paper px-4 py-3.5 text-[15px] text-ink outline-none transition placeholder:text-muted focus:border-ember focus:ring-2 focus:ring-ember/20"
          />
        </div>

        {/* Мета-заметка */}
        <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-muted">
          <Clock width={13} height={13} />
          Лидер получит уведомление сразу
        </p>
      </div>
    </div>
  );
}
