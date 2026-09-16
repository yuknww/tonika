import type { InlineChord } from "@/features/chords/types";

/** Строка песни, разобранная на текст без скобок и инлайн-аккорды. */
export interface LyricLine {
  chords: InlineChord[];
  text: string;
}

/** Обратная `parseLyricLine`: собирает строку ChordPro из текста и смещений аккордов. */
export function serializeLyricLine(line: LyricLine): string {
  const ordered = line.chords
    .map((chord, order) => ({
      chord: chord.chord,
      at: Math.max(0, Math.min(chord.at, line.text.length)),
      order,
    }))
    // При равных смещениях сохраняем порядок массива: два тапа в одно место
    // должны дать `[Dm][C]`, а не переставленное наугад.
    .sort((a, b) => a.at - b.at || a.order - b.order);

  let out = "";
  let cursor = 0;
  for (const item of ordered) {
    out += line.text.slice(cursor, item.at) + `[${item.chord}]`;
    cursor = item.at;
  }
  return out + line.text.slice(cursor);
}

/** Строка без слов: только аккорды (проигрыш, вступление). */
export function isChordOnlyLine(line: LyricLine): boolean {
  return !line.text.trim() && line.chords.length > 0;
}

/**
 * Приводит строку без слов к каноническому виду `[C] [F/C] [G]`.
 *
 * После нормализации `at` — это номер слота (`0..n-1`), а текст ровно `n-1` пробел.
 * Тогда общие операции работают и здесь, но перемещение в такой строке — это обмен
 * слотами: сдвиг на один символ столкнул бы два аккорда в одну позицию.
 *
 * Цена: выравнивающие пробелы из импорта (`[C]    [F]`) теряются. Незаметно —
 * ветка чтения строки без слов их и так игнорирует, и трогается только правимая строка.
 */
export function normalizeChordOnlyLine(chords: InlineChord[]): LyricLine {
  const ordered = chords
    .map((chord, order) => ({ chord: chord.chord, at: chord.at, order }))
    .sort((a, b) => a.at - b.at || a.order - b.order);

  return {
    chords: ordered.map((item, slot) => ({ chord: item.chord, at: slot })),
    text: " ".repeat(Math.max(0, ordered.length - 1)),
  };
}

/**
 * Осталась ли в тексте литеральная `[` — признак незакрытой скобки в исходнике.
 *
 * `parseLyricLine("Бог [D так")` оставляет `[D так` в тексте. Вставка аккорда рядом
 * сериализовалась бы в `Бог [[Am]D так`, что перечитывается как аккорд `[Am`. Такие
 * строки визуальный редактор не правит и отправляет во вкладку ChordPro.
 *
 * Одиночная `]` при этом безопасна: `a]b` + аккорд на 1 даёт `a[Am]]b` и перечитывается точно.
 */
export function hasLiteralOpenBracket(text: string): boolean {
  return text.includes("[");
}
