import type { InlineChord } from "@/features/chords/types";

/** Ссылка на аккорд строки: имя, смещение и индекс в массиве аккордов строки. */
export interface ChordRef {
  chord: string;
  /**
   * Индекс в массиве аккордов строки — идентичность аккорда при правках.
   *
   * Адресовать аккорд по `at` нельзя: перемещение меняет именно `at`. А два аккорда
   * на одном смещении (реальный случай) по `at` вообще не различить.
   */
  index: number;
  at: number;
}

/** Ячейка строки: кусок текста и аккорды, стоящие на его первом символе. */
export interface LineCell {
  at: number;
  text: string;
  chords: ChordRef[];
}

/** Ячейка строки в режиме чтения: склеенные аккорды и кусок текста. */
export interface ChordCell {
  chord: string | null;
  text: string;
}

/**
 * Режет строку на «слова» из ячеек «аккорды + их кусок текста».
 *
 * Зачем не абсолютное позиционирование: раньше аккорд ставился `left: {at}ch`, где `ch` —
 * ширина символа моношрифта аккорда, а текст набран пропорциональным и другим кеглем.
 * Позиции расходились в полтора раза, а на телефоне строка переносилась, ряд аккордов — нет,
 * и всё после переноса указывало в пустоту.
 *
 * Здесь перенос допустим только между словами, поэтому аккорд в середине слова
 * (`все[D]гда`) не отрывается от своего слога. Внутри слова ячейки идут подряд, и колонка
 * расширяется под тот из двух элементов, который шире, — так аккорды не наезжают друг на друга.
 *
 * Аккорды на одном смещении остаются отдельными ссылками: редактор рисует их отдельными
 * чипами, чтобы каждый можно было выбрать и удалить, а режим чтения склеивает их пробелом.
 */
export function buildLineCells(text: string, chords: InlineChord[]): LineCell[][] {
  const byAt = new Map<number, ChordRef[]>();
  chords.forEach(({ chord, at }, index) => {
    const existing = byAt.get(at);
    const ref: ChordRef = { chord, index, at };
    if (existing) existing.push(ref);
    else byAt.set(at, [ref]);
  });

  const words: LineCell[][] = [];
  let word: LineCell[] = [];
  let cell: LineCell | null = null;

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
    const refs = byAt.get(i);
    if (refs !== undefined) {
      closeCell();
    }
    if (!cell) {
      cell = { at: i, text: "", chords: refs ?? [] };
    }
    cell.text += text[i];
    // Пробел закрывает слово: только между словами и можно переносить строку.
    if (text[i] === " ") {
      closeWord();
    }
  }
  closeWord();

  appendTailCells(words, byAt, text.length);
  return words;
}

/**
 * Дописывает аккорды, стоящие за концом строки (смена гармонии на последнюю долю).
 *
 * Цепляем их к последнему слову, а не отдельным словом: иначе перенос строки отрывал
 * аккорд и выбрасывал к левому краю следующего ряда, где он указывал в пустоту.
 */
function appendTailCells(
  words: LineCell[][],
  byAt: Map<number, ChordRef[]>,
  textLength: number,
): void {
  const tailAts = [...byAt.keys()].filter((at) => at >= textLength).sort((a, b) => a - b);

  for (const at of tailAts) {
    const cell: LineCell = { at, text: "", chords: byAt.get(at) ?? [] };
    const last = words[words.length - 1];
    if (last) {
      last.push(cell);
    } else {
      words.push([cell]);
    }
  }
}

/** Раскладка для режима чтения: аккорды ячейки склеены пробелом. */
export function buildChordWords(text: string, chords: InlineChord[]): ChordCell[][] {
  return buildLineCells(text, chords).map((word) =>
    word.map((cell) => ({
      chord: cell.chords.length > 0 ? cell.chords.map((ref) => ref.chord).join(" ") : null,
      text: cell.text,
    })),
  );
}
