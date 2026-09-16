import type { LineCell } from "@/features/chords/chordWords";

/** Место, куда можно поставить аккорд, с подписью для скринридера. */
export interface InsertionTarget {
  at: number;
  label: string;
}

/**
 * Начала слов плюс конец строки — цели, достижимые с клавиатуры.
 *
 * Пальцем и мышью точность до буквы даёт текстовый хит-тест браузера
 * (`caretRangeFromPoint`), а стрелками ходить по каждому символу невыносимо,
 * поэтому клавиатурные цели — по словам.
 */
export function insertionTargets(words: LineCell[][], text: string): InsertionTarget[] {
  const seen = new Map<number, string>();

  if (text.length > 0) seen.set(0, wordLabelAt(text, 0));
  for (const word of words) {
    const first = word[0];
    if (first && first.at < text.length) {
      seen.set(first.at, wordLabelAt(text, first.at));
    }
  }
  seen.set(text.length, "конец строки");

  return [...seen.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([at, label]) => ({ at, label }));
}

/** Границы слова, внутри которого стоит смещение. */
export function wordRangeAt(text: string, at: number): { from: number; to: number } {
  const anchor = Math.max(0, Math.min(at, text.length));

  let from = anchor;
  while (from > 0 && text[from - 1] !== " ") from -= 1;

  let to = anchor;
  while (to < text.length && text[to] !== " ") to += 1;

  return { from, to };
}

/** Следующая цель после указанного смещения, либо `null` — строка закончилась. */
export function nextTarget(targets: InsertionTarget[], current: number): number | null {
  for (const target of targets) {
    if (target.at > current) return target.at;
  }
  return null;
}

function wordLabelAt(text: string, at: number): string {
  const range = wordRangeAt(text, at);
  const word = text.slice(range.from, range.to).trim();
  return word || "пробел";
}
