import type { ChordProBlock } from "@/features/chords/types";

interface ChordLineProps {
  chords: { chord: string; at: number }[];
  text: string;
  variant?: "day" | "stage";
  textSize?: "md" | "lg" | "xl";
}

/** Строка текста с аккордами над слогами (моноширинное позиционирование). */
export function ChordLine({ chords, text, variant = "day", textSize = "md" }: ChordLineProps) {
  const chordClass =
    variant === "stage"
      ? "font-mono font-bold text-chord"
      : "font-mono font-bold text-ember";

  const textClass = (() => {
    if (variant === "stage") {
      if (textSize === "xl") return "font-display text-[2.2rem] leading-[1.12] text-stageText";
      if (textSize === "lg") return "font-display text-[1.9rem] leading-[1.15] text-stageText";
      return "font-display text-[1.6rem] leading-[1.2] text-stageText";
    }
    if (textSize === "lg") return "font-display text-[1.55rem] leading-[1.22] text-ink";
    return "font-display text-[1.4rem] leading-[1.25] text-ink";
  })();

  const chordSize =
    variant === "stage"
      ? textSize === "xl"
        ? "text-[17px]"
        : "text-[15px]"
      : "text-[13px]";

  if (!text.trim() && chords.length === 0) {
    return null;
  }

  // Строка только с аккордами (вступление, проигрыш) — без абсолютного позиционирования
  if (!text.trim() && chords.length > 0) {
    return (
      <div
        className={`flex flex-wrap gap-x-3 gap-y-1 ${variant === "stage" ? "mb-5" : "mb-4"} ${chordClass} ${chordSize}`}
      >
        {chords.map((ch, index) => (
          <span key={`${ch.chord}-${index}`}>{ch.chord}</span>
        ))}
      </div>
    );
  }

  return (
    <div className={`relative ${variant === "stage" ? "mb-5" : "mb-4"}`}>
      {chords.length > 0 && (
        <div className={`relative h-5 ${chordClass} ${chordSize}`} aria-hidden>
          {chords.map((ch, index) => (
            <span key={`${ch.at}-${ch.chord}-${index}`} className="absolute" style={{ left: `${ch.at}ch` }}>
              {ch.chord}
            </span>
          ))}
        </div>
      )}
      {text ? <p className={textClass}>{text}</p> : null}
    </div>
  );
}

interface ChordProSheetProps {
  blocks: ChordProBlock[];
  variant?: "day" | "stage";
  textSize?: "md" | "lg" | "xl";
}

/** Рендер распарсенного ChordPro: секции, строки с аккордами, пустые строки. */
export function ChordProSheet({ blocks, variant = "day", textSize = "md" }: ChordProSheetProps) {
  const sectionClass =
    variant === "stage"
      ? "mb-3 font-mono text-[12px] uppercase tracking-[0.2em] text-glow"
      : "mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-ember";

  return (
    <div>
      {blocks.map((block, index) => {
        if (block.type === "blank") {
          return <div key={`blank-${index}`} className="h-3" aria-hidden />;
        }
        if (block.type === "section") {
          return (
            <p key={`section-${index}`} className={`${sectionClass} ${index > 0 ? "mt-7" : ""}`}>
              {block.title}
            </p>
          );
        }
        if (block.type === "lyric") {
          return (
            <ChordLine
              key={`lyric-${index}`}
              chords={block.chords}
              text={block.text}
              variant={variant}
              textSize={textSize}
            />
          );
        }
        return null;
      })}
    </div>
  );
}

interface TransposeControlsProps {
  targetKey: string;
  displayMode: "letters" | "nashville";
  onTranspose: (direction: 1 | -1) => void;
  onToggleNashville: () => void;
  variant?: "day" | "stage";
}

/** Кнопки ± и переключатель Nashville/буквы. */
export function TransposeControls({
  targetKey,
  displayMode,
  onTranspose,
  onToggleNashville,
  variant = "day",
}: TransposeControlsProps) {
  const isStage = variant === "stage";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        className={`flex items-center gap-1 rounded-full p-1 ${
          isStage ? "bg-white/10" : "border border-line bg-paper"
        }`}
        role="group"
        aria-label="Транспонирование"
      >
        <button
          type="button"
          onClick={() => onTranspose(-1)}
          aria-label="Транспонировать на полтона вниз"
          className={`grid h-9 w-9 place-items-center rounded-full font-mono text-lg transition active:scale-95 ${
            isStage ? "text-stageText hover:bg-white/10" : "text-inkSoft hover:bg-ink/5"
          }`}
        >
          −
        </button>
        <span
          className={`min-w-10 text-center font-mono text-sm font-bold ${
            isStage ? "text-chord" : "text-ink"
          }`}
          aria-live="polite"
        >
          {displayMode === "nashville" ? "1–7" : targetKey}
        </span>
        <button
          type="button"
          onClick={() => onTranspose(1)}
          aria-label="Транспонировать на полтона вверх"
          className={`grid h-9 w-9 place-items-center rounded-full font-mono text-lg transition active:scale-95 ${
            isStage ? "text-stageText hover:bg-white/10" : "text-inkSoft hover:bg-ink/5"
          }`}
        >
          +
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleNashville}
        aria-label={
          displayMode === "nashville"
            ? "Показать аккорды буквами"
            : "Показать аккорды числами (Nashville)"
        }
        className={`rounded-full px-3 py-2 text-[12px] font-semibold transition active:scale-95 ${
          isStage
            ? "bg-white/10 text-stageText"
            : "border border-line bg-card text-ink"
        }`}
      >
        {displayMode === "nashville" ? "Буквы" : "Nashville"}
      </button>
    </div>
  );
}
