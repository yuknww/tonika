import { classifyLine, parseLyricLine } from "@/features/chords/parseChordPro";
import type { InlineChord } from "@/features/chords/types";
import { isValidChord } from "@/features/chords/edit/chordTokens";
import { insertLine, lineCount, readLine, removeLine, replaceLine } from "@/features/chords/edit/lines";
import {
  hasLiteralOpenBracket,
  isChordOnlyLine,
  normalizeChordOnlyLine,
  serializeLyricLine,
  type LyricLine,
} from "@/features/chords/edit/serializeLine";
import type { ChordEditRejection } from "@/features/chords/edit/rejections";
import { wordRangeAt } from "@/features/chords/edit/targets";

/** Какой аккорд правим: строка плюс индекс в её массиве аккордов. */
export interface ChordSelection {
  lineIndex: number;
  chordIndex: number;
}

/** Куда ставим аккорд: строка плюс смещение в её тексте. */
export interface ChordTarget {
  lineIndex: number;
  at: number;
}

export type { ChordEditRejection } from "@/features/chords/edit/rejections";

/**
 * Результат правки: новый текст, новое выделение и причина отказа.
 *
 * Возвращать новое выделение обязан каждая операция. Вставка сдвигает индексы всех
 * последующих аккордов, перемещение пересортировывает массив — без обновлённого индекса
 * «выделенный чип» после любой правки молча указывает на соседа, и цепочка
 * драг → сдвиг → сдвиг даёт мусор.
 */
export interface ChordEditResult {
  content: string;
  selection: ChordSelection | null;
  rejected: ChordEditRejection | null;
}

interface LineContext {
  line: LyricLine;
  chordOnly: boolean;
}

/**
 * Готовит строку к правке.
 *
 * Разбираем `parseLyricLine`, а не `parseChordPro`: тот обрезает хвостовые пробелы.
 * Массивы из `parseLyricLine` всегда упорядочены по `at` по возрастанию (парсер идёт
 * слева направо), и все операции ниже это сохраняют — поэтому индекс аккорда переживает
 * запись и повторное чтение.
 */
function openLine(content: string, lineIndex: number): LineContext | ChordEditRejection {
  const raw = readLine(content, lineIndex);
  if (raw === null) return "line-not-found";
  // Что это за строка, решает тот же классификатор, что и рендер: иначе лист
  // показывал бы строку редактируемой, а операция молча её отвергала.
  if (classifyLine(raw).type !== "lyric") return "not-a-lyric-line";

  // Разбираем `parseLyricLine` по сырой строке, а не берём текст из блока: тот
  // обрезает хвостовые пробелы, и первая же правка нормализовала бы чужое форматирование.
  const parsed = parseLyricLine(raw);
  if (hasLiteralOpenBracket(parsed.text)) return "literal-bracket";

  if (isChordOnlyLine(parsed)) {
    return { line: normalizeChordOnlyLine(parsed.chords), chordOnly: true };
  }
  return { line: parsed, chordOnly: false };
}

function writeLine(content: string, lineIndex: number, ctx: LineContext): string {
  const line = ctx.chordOnly ? normalizeChordOnlyLine(ctx.line.chords) : ctx.line;
  return replaceLine(content, lineIndex, serializeLyricLine(line));
}

function reject(content: string, rejected: ChordEditRejection): ChordEditResult {
  return { content, selection: null, rejected };
}

/**
 * Куда вставить аккорд в массиве, чтобы порядок остался по возрастанию `at`.
 *
 * Не сортировка: вставляем после всех аккордов с `at <= целевого`, поэтому два тапа
 * в одно место дают `[Dm][C]` в порядке тапов.
 */
function insertionIndex(chords: InlineChord[], at: number): number {
  let position = 0;
  chords.forEach((existing, index) => {
    if (existing.at <= at) position = index + 1;
  });
  return position;
}

function clampAt(at: number, length: number): number {
  return Math.max(0, Math.min(at, length));
}

/** Аккорд по выделению, либо `null`, если его там уже нет. */
export function chordAt(content: string, selection: ChordSelection): InlineChord | null {
  const ctx = openLine(content, selection.lineIndex);
  if (typeof ctx === "string") return null;
  return ctx.line.chords[selection.chordIndex] ?? null;
}

/** Строка без слов (проигрыш): перемещение в ней — обмен слотами, а не сдвиг на символ. */
export function isChordOnlyAt(content: string, lineIndex: number): boolean {
  const ctx = openLine(content, lineIndex);
  return typeof ctx === "string" ? false : ctx.chordOnly;
}

/** Ставит аккорд на смещение (в строке без слов — на номер слота). */
export function insertChord(
  content: string,
  target: ChordTarget,
  chord: string,
): ChordEditResult {
  if (!isValidChord(chord)) return reject(content, "invalid-chord");

  const ctx = openLine(content, target.lineIndex);
  if (typeof ctx === "string") return reject(content, ctx);

  const at = clampAt(target.at, ctx.line.text.length);
  const position = insertionIndex(ctx.line.chords, at);
  const chords = [...ctx.line.chords];
  chords.splice(position, 0, { chord, at });

  return {
    content: writeLine(content, target.lineIndex, { ...ctx, line: { ...ctx.line, chords } }),
    selection: { lineIndex: target.lineIndex, chordIndex: position },
    rejected: null,
  };
}

/** Меняет имя аккорда, оставляя его на месте. */
export function replaceChord(
  content: string,
  selection: ChordSelection,
  chord: string,
): ChordEditResult {
  if (!isValidChord(chord)) return reject(content, "invalid-chord");

  const ctx = openLine(content, selection.lineIndex);
  if (typeof ctx === "string") return reject(content, ctx);

  const existing = ctx.line.chords[selection.chordIndex];
  if (!existing) return reject(content, "no-chord");

  const chords = [...ctx.line.chords];
  chords[selection.chordIndex] = { chord, at: existing.at };

  return {
    content: writeLine(content, selection.lineIndex, { ...ctx, line: { ...ctx.line, chords } }),
    selection,
    rejected: null,
  };
}

/**
 * Убирает аккорд.
 *
 * Если это был последний аккорд строки без слов, строка остаётся пустой, но не удаляется:
 * удаление сдвинуло бы индексы всех последующих строк.
 */
export function removeChord(content: string, selection: ChordSelection): ChordEditResult {
  const ctx = openLine(content, selection.lineIndex);
  if (typeof ctx === "string") return reject(content, ctx);
  if (!ctx.line.chords[selection.chordIndex]) return reject(content, "no-chord");

  const chords = [...ctx.line.chords];
  chords.splice(selection.chordIndex, 1);

  return {
    content: writeLine(content, selection.lineIndex, { ...ctx, line: { ...ctx.line, chords } }),
    selection: null,
    rejected: null,
  };
}

/** Переносит аккорд на другое смещение — в той же строке или в другую. */
export function moveChord(
  content: string,
  selection: ChordSelection,
  target: ChordTarget,
): ChordEditResult {
  if (target.lineIndex !== selection.lineIndex) {
    return moveAcrossLines(content, selection, target);
  }

  const ctx = openLine(content, selection.lineIndex);
  if (typeof ctx === "string") return reject(content, ctx);

  const moving = ctx.line.chords[selection.chordIndex];
  if (!moving) return reject(content, "no-chord");

  const at = clampAt(target.at, ctx.line.text.length);
  const chords = [...ctx.line.chords];
  chords.splice(selection.chordIndex, 1);
  const position = insertionIndex(chords, at);
  chords.splice(position, 0, { chord: moving.chord, at });

  return {
    content: writeLine(content, selection.lineIndex, { ...ctx, line: { ...ctx.line, chords } }),
    selection: { lineIndex: selection.lineIndex, chordIndex: position },
    rejected: null,
  };
}

/**
 * Перенос в другую строку: удалить, затем вставить по результату.
 *
 * Безопасно, потому что `replaceLine` не меняет число строк — индексы остаются валидными
 * между двумя операциями.
 *
 * Целевую строку проверяем **до** удаления. Иначе отказ вставки вернул бы текст, из
 * которого аккорд уже вырезан: он исчезал бы насовсем, а сверху приходило бы невнятное
 * «сюда аккорд не поставить».
 */
function moveAcrossLines(
  content: string,
  selection: ChordSelection,
  target: ChordTarget,
): ChordEditResult {
  const moving = chordAt(content, selection);
  if (!moving) return reject(content, "no-chord");
  if (!isValidChord(moving.chord)) return reject(content, "invalid-chord");

  const destination = openLine(content, target.lineIndex);
  if (typeof destination === "string") return reject(content, destination);

  const removed = removeChord(content, selection);
  if (removed.rejected) return removed;

  return insertChord(removed.content, target, moving.chord);
}

/**
 * Меняет порядок аккордов в строке без слов.
 *
 * `insertionSlot` — позиция вставки в текущем порядке (`0..n`), как её показывает
 * маркер сброса между чипами. После изъятия аккорда всё, что стояло выше, сдвигается
 * на единицу — отсюда поправка ниже.
 */
export function reorderChordOnly(
  content: string,
  selection: ChordSelection,
  insertionSlot: number,
): ChordEditResult {
  const ctx = openLine(content, selection.lineIndex);
  if (typeof ctx === "string") return reject(content, ctx);
  if (!ctx.chordOnly) return reject(content, "no-chord");

  const moving = ctx.line.chords[selection.chordIndex];
  if (!moving) return reject(content, "no-chord");

  const chords = [...ctx.line.chords];
  chords.splice(selection.chordIndex, 1);

  const slot =
    insertionSlot > selection.chordIndex ? insertionSlot - 1 : insertionSlot;
  const position = Math.max(0, Math.min(slot, chords.length));
  chords.splice(position, 0, { chord: moving.chord, at: position });

  return {
    content: writeLine(content, selection.lineIndex, { ...ctx, line: { ...ctx.line, chords } }),
    selection: { lineIndex: selection.lineIndex, chordIndex: position },
    rejected: null,
  };
}

/**
 * Сдвигает аккорд на один символ или на слово; в строке без слов — меняет с соседом.
 *
 * На границе строки это осознанный no-op с сохранением выделения, а не отказ: повторные
 * тапы по `‹` должны быть идемпотентны, а не сыпать ошибками.
 */
export function nudgeChord(
  content: string,
  selection: ChordSelection,
  delta: 1 | -1,
  granularity: "char" | "word" = "char",
): ChordEditResult {
  const ctx = openLine(content, selection.lineIndex);
  if (typeof ctx === "string") return reject(content, ctx);

  const moving = ctx.line.chords[selection.chordIndex];
  if (!moving) return reject(content, "no-chord");

  if (ctx.chordOnly) {
    const last = ctx.line.chords.length - 1;
    if ((delta < 0 && selection.chordIndex === 0) || (delta > 0 && selection.chordIndex === last)) {
      return { content, selection, rejected: null };
    }
    const slot = delta > 0 ? selection.chordIndex + 2 : selection.chordIndex - 1;
    return reorderChordOnly(content, selection, slot);
  }

  const at =
    granularity === "word"
      ? neighbourWordStart(ctx.line.text, moving.at, delta)
      : moving.at + delta;

  if (at < 0 || at > ctx.line.text.length) {
    return { content, selection, rejected: null };
  }
  return moveChord(content, selection, { lineIndex: selection.lineIndex, at });
}

function neighbourWordStart(text: string, at: number, delta: 1 | -1): number {
  const range = wordRangeAt(text, at);
  if (delta > 0) {
    return range.to >= text.length ? text.length : wordRangeAt(text, range.to + 1).from;
  }
  return range.from === 0 ? 0 : wordRangeAt(text, range.from - 1).from;
}

/**
 * Добавляет строку без слов (проигрыш, вступление) после указанной.
 *
 * Внимание: в отличие от остальных операций, эта **меняет число строк**, поэтому все
 * индексы ниже точки вставки сдвигаются. Выделение обязательно берётся из результата,
 * а не сохраняется вызывающим — иначе оно начнёт указывать на соседнюю строку.
 */
export function insertChordLine(
  content: string,
  afterLineIndex: number,
  chord: string,
): ChordEditResult {
  if (!isValidChord(chord)) return reject(content, "invalid-chord");

  const total = lineCount(content);
  const at = Math.max(0, Math.min(afterLineIndex + 1, total));
  const next = insertLine(content, at, serializeLyricLine({ chords: [{ chord, at: 0 }], text: "" }));

  return {
    content: next,
    selection: { lineIndex: at, chordIndex: 0 },
    rejected: null,
  };
}

/**
 * Удаляет строку целиком — только пустую или строку без слов.
 *
 * Строку с текстом так не удаляем: слова песни теряются молча, а вернуть их можно
 * только отменой. Для этого есть вкладка ChordPro.
 */
export function removeLineIfChordOnly(content: string, lineIndex: number): ChordEditResult {
  const raw = readLine(content, lineIndex);
  if (raw === null) return reject(content, "line-not-found");

  const parsed = parseLyricLine(raw);
  if (parsed.text.trim()) return reject(content, "not-a-lyric-line");
  if (lineCount(content) <= 1) return reject(content, "line-not-found");

  return { content: removeLine(content, lineIndex), selection: null, rejected: null };
}
