import type { InlineChord } from "@/features/chords/types";

/** Ячейка строки: аккорд и кусок текста, к которому он относится. */
export interface ChordCell {
  chord: string | null;
  text: string;
}

/**
 * Режет строку на «слова» из ячеек «аккорд + его кусок текста».
 *
 * Зачем не абсолютное позиционирование: раньше аккорд ставился `left: {at}ch`, где `ch` —
 * ширина символа моношрифта аккорда, а текст набран пропорциональным и другим кеглем.
 * Позиции расходились в полтора раза, а на телефоне строка переносилась, ряд аккордов — нет,
 * и всё после переноса указывало в пустоту.
 *
 * Здесь перенос допустим только между словами, поэтому аккорд в середине слова
 * (`все[D]гда`) не отрывается от своего слога. Внутри слова ячейки идут подряд, и колонка
 * расширяется под тот из двух элементов, который шире, — так аккорды не наезжают друг на друга.
 */
export function buildChordWords(text: string, chords: InlineChord[]): ChordCell[][] {
  const chordAt = new Map<number, string>();
  for (const { chord, at } of chords) {
    const prev = chordAt.get(at);
    // Два аккорда на одной позиции иначе перекрыли бы друг друга.
    chordAt.set(at, prev ? `${prev} ${chord}` : chord);
  }

  const words: ChordCell[][] = [];
  let word: ChordCell[] = [];
  let cell: ChordCell | null = null;

  const closeCell = () => {
    if (cell) {
      word.push(cell);
      cell = null;
    }
  };

  const closeWord = () => {
    closeCell();
    if (word.length > 0) {
      words.push(word);
      word = [];
    }
  };

  for (let i = 0; i < text.length; i += 1) {
    const chord = chordAt.get(i);
    if (chord !== undefined) {
      closeCell();
    }
    if (!cell) {
      cell = { chord: chord ?? null, text: "" };
    }
    cell.text += text[i];
    // Пробел закрывает слово: только между словами и можно переносить строку.
    if (text[i] === " ") {
      closeWord();
    }
  }
  closeWord();

  // Аккорд может стоять за концом строки — например, смена гармонии на последнюю долю.
  for (const [at, chord] of chordAt) {
    if (at >= text.length) {
      words.push([{ chord, text: "" }]);
    }
  }

  return words;
}
