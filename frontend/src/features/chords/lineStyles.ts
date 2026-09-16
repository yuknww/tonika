/**
 * Типографика строки с аккордами — одна на чтение и на правку.
 *
 * Вынесено из `components.tsx`, чтобы кегли и отступы не разъехались между тем,
 * что человек правит, и тем, что он потом читает на сцене.
 */

export type ChordLineVariant = "day" | "stage";
export type ChordTextSize = "md" | "lg" | "xl";

export interface ChordLineTypography {
  /** Начертание аккорда без цвета — чтобы выбранный чип не склеивал два `text-*`. */
  chordFont: string;
  chordColor: string;
  chordClass: string;
  textClass: string;
  chordSize: string;
  gap: string;
}

const CHORD_FONT = "font-mono font-bold";

// Сцена: телефон на стойке, читать надо с 1,5–2 метров.
// Текст — гротеск (Golos Text): у Yeseva One засечки и тонкие штрихи, на тёмном экране
// с расстояния они «проваливаются». Аккорды держим ~0,65 от кегля текста.
const STAGE_SIZES = {
  md: { text: "text-[1.6rem] leading-[1.25]", chord: "text-[17px]" },
  lg: { text: "text-[1.9rem] leading-[1.22]", chord: "text-[20px]" },
  xl: { text: "text-[2.2rem] leading-[1.2]", chord: "text-[23px]" },
} as const;

/**
 * Классы строки для нужного режима.
 *
 * В режиме правки текст набран гротеском и мельче: пальцем надо попадать по слогу,
 * а тач-цель в 44px при кегле песни разносит строки слишком далеко. Совпадение
 * с режимом чтения — по структуре, а не по метрикам.
 */
export function chordLineTypography(
  variant: ChordLineVariant,
  textSize: ChordTextSize,
  editing = false,
): ChordLineTypography {
  const isStage = variant === "stage";
  const stage = STAGE_SIZES[textSize];

  if (editing) {
    return {
      chordFont: CHORD_FONT,
      chordColor: "text-emberStrong",
      chordClass: `${CHORD_FONT} text-emberStrong`,
      textClass: "font-sans text-[1.05rem] font-medium leading-[1.35] text-ink",
      chordSize: "text-[13px]",
      gap: "mb-1",
    };
  }

  const chordColor = isStage ? "text-chord" : "text-ember";

  return {
    chordFont: CHORD_FONT,
    chordColor,
    chordClass: `${CHORD_FONT} ${chordColor}`,
    textClass: isStage
      ? `font-sans font-medium ${stage.text} text-stageText`
      : textSize === "lg"
        ? "font-display text-[1.55rem] leading-[1.22] text-ink"
        : "font-display text-[1.4rem] leading-[1.25] text-ink",
    chordSize: isStage ? stage.chord : "text-[13px]",
    gap: isStage ? "mb-5" : "mb-4",
  };
}
