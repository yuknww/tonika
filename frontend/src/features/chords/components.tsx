import { buildChordWords } from "@/features/chords/chordWords";
import { chordLineTypography } from "@/features/chords/lineStyles";
import type { ChordProBlock } from "@/features/chords/types";

interface ChordLineProps {
  chords: { chord: string; at: number }[];
  text: string;
  variant?: "day" | "stage";
  textSize?: "md" | "lg" | "xl";
}

/** Строка текста с аккордами над своими слогами. */
export function ChordLine({ chords, text, variant = "day", textSize = "md" }: ChordLineProps) {
  const { chordClass, textClass, chordSize, gap } = chordLineTypography(variant, textSize);

  if (!text.trim() && chords.length === 0) {
    return null;
  }

  // Строка без слов (вступление, проигрыш) — просто ряд аккордов.
  if (!text.trim() && chords.length > 0) {
    return (
      <div className={`flex flex-wrap gap-x-3 gap-y-1 ${gap} ${chordClass} ${chordSize}`}>
        {chords.map((ch, index) => (
          <span key={`${ch.chord}-${index}`}>{ch.chord}</span>
        ))}
      </div>
    );
  }

  // Строка без аккордов — обычный абзац, пустой ряд под аккорды не резервируем.
  if (chords.length === 0) {
    return <p className={`${gap} ${textClass}`}>{text}</p>;
  }

  const words = buildChordWords(text, chords);

  return (
    <div className={gap}>
      {/* Раскладка режет строку на слова и слоги — в дереве доступности она рассыпалась бы
          на бессвязные куски. Скринридеру отдаём цельную строку, вёрстку прячем. */}
      <p className="sr-only">{text}</p>
      {/* items-start, а не items-end: ряд аккордов — первый ребёнок ячейки, и
          выравнивать надо по нему. У ячейки для аккорда за концом строки текстовый
          спан пуст, поэтому она вдвое ниже соседних — при выравнивании по низу её
          аккорд уезжал на уровень слов и читался как часть текста. */}
      <div className={`flex flex-wrap items-start ${textClass}`} aria-hidden>
        {words.map((cells, wordIndex) => (
          // Слово — один flex-элемент: перенос строки возможен только между словами.
          <span key={wordIndex} className="inline-flex">
            {cells.map((cell, cellIndex) => (
              <span key={cellIndex} className="inline-flex flex-col">
                <span className={`${chordClass} ${chordSize} leading-none ${cell.chord ? "pe-3" : ""}`}>
                  {cell.chord ?? "\u00A0"}
                </span>
                <span className="whitespace-pre">{cell.text}</span>
              </span>
            ))}
          </span>
        ))}
      </div>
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
      ? "mb-3 font-mono text-[14px] font-bold uppercase tracking-[0.16em] text-glow"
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
