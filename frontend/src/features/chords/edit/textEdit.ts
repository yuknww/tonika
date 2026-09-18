import { classifyLine } from "@/features/chords/parseChordPro";
import type { ChordProBlock, InlineChord } from "@/features/chords/types";
import { serializeSectionLine } from "@/features/chords/edit/insertParts";
import type { ChordEditRejection } from "@/features/chords/edit/rejections";
import { readLine, replaceLine } from "@/features/chords/edit/lines";
import {
  hasLiteralOpenBracket,
  isChordOnlyLine,
  serializeLyricLine,
  type LyricLine,
} from "@/features/chords/edit/serializeLine";
import { wordRangeAt } from "@/features/chords/edit/targets";

/** Результат правки слов: новый текст, куда встать маркеру и причина отказа. */
export interface TextEditResult {
  content: string;
  /** Смещение для маркера после правки, либо `null` — вставать некуда. */
  caretAt: number | null;
  rejected: ChordEditRejection | null;
}

/** Строка, у которой есть что править словами. */
export interface EditableLineText {
  kind: "lyric" | "section";
  text: string;
}

function reject(content: string, rejected: ChordEditRejection): TextEditResult {
  return { content, caretAt: null, rejected };
}

/** Длина общего начала двух строк. */
function commonPrefix(a: string, b: string): number {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) i += 1;
  return i;
}

/** Длина общего хвоста, не залезающая в уже сосчитанный префикс. */
function commonSuffix(a: string, b: string, prefix: number): number {
  const limit = Math.min(a.length - prefix, b.length - prefix);
  let i = 0;
  while (i < limit && a[a.length - 1 - i] === b[b.length - 1 - i]) i += 1;
  return i;
}

interface Anchors {
  prefix: number;
  tailStart: number;
  delta: number;
  fallback: number;
}

/**
 * Новое смещение одного аккорда.
 *
 * Хвост проверяем раньше префикса: на границе — дописали букву в конец слова — аккорд
 * должен уехать вместе со своими буквами, а не остаться на стыке.
 */
function remapOne(at: number, anchors: Anchors): number {
  if (at >= anchors.tailStart) return at + anchors.delta;
  if (at <= anchors.prefix) return at;
  return anchors.fallback;
}

/**
 * Переносит аккорды на новые смещения после правки слов.
 *
 * Якорями служат общий префикс и общий суффикс: на точечной опечатке они обжимают
 * ровно её, и ни один аккорд за пределами исправленного места не двигается. Аккорд,
 * попавший внутрь переписанного участка, прижимается к началу слова, занявшего место
 * старого: буквы, на которых он висел, стёрты, и честного места у него нет.
 */
export function remapChordOffsets(
  oldText: string,
  newText: string,
  chords: InlineChord[],
): InlineChord[] {
  const prefix = commonPrefix(oldText, newText);
  const suffix = commonSuffix(oldText, newText, prefix);
  const anchors: Anchors = {
    prefix,
    tailStart: oldText.length - suffix,
    delta: newText.length - oldText.length,
    fallback: wordRangeAt(newText, prefix).from,
  };

  return chords
    .map((chord, order) => ({ chord: chord.chord, at: remapOne(chord.at, anchors), order }))
    // Прижатые к одному месту аккорды могли встать впереди тех, что стояли раньше.
    // Массив обязан остаться упорядоченным по `at`: на этом держится индекс аккорда.
    .sort((a, b) => a.at - b.at || a.order - b.order)
    .map(({ chord, at }) => ({ chord, at }));
}

/**
 * Слова строки вместе с её аккордами, если эту строку вообще правят кареткой.
 *
 * Пустая строка сюда входит: первая набранная буква превращает её в строку песни,
 * и на этом же держится пункт «+ Строка слов». А строка без слов, но с аккордами —
 * это проигрыш, там `at` номер слота, а не смещение в тексте, и печатать в ней нечего.
 */
function editableLyric(block: ChordProBlock): LyricLine | null {
  if (block.type === "blank") return { chords: [], text: "" };
  if (block.type !== "lyric") return null;
  return isChordOnlyLine(block) ? null : { chords: block.chords, text: block.text };
}

/** Текст, который правится кареткой: слова строки или заголовок секции. */
export function caretTextAt(content: string, lineIndex: number): EditableLineText | null {
  const raw = readLine(content, lineIndex);
  if (raw === null) return null;

  const block = classifyLine(raw);
  if (block.type === "section") return { kind: "section", text: block.title };

  const lyric = editableLyric(block);
  return lyric ? { kind: "lyric", text: lyric.text } : null;
}

/** Заменяет слова строки, перенося аккорды на новые смещения. */
export function setLineText(content: string, lineIndex: number, text: string): TextEditResult {
  const raw = readLine(content, lineIndex);
  if (raw === null) return reject(content, "line-not-found");

  const next = text.replace(/\r/g, "").trimEnd();
  // Перевод строки внутри одной строки сломал бы равенство «индекс блока = индекс строки»,
  // на котором стоит вся построчная правка.
  if (next.includes("\n")) return reject(content, "text-multiline");

  const before = editableLyric(classifyLine(raw));
  if (!before) return reject(content, "not-editable-text");

  // Скобка в тексте ломает запись: `Бог [` плюс аккорд рядом даёт `Бог [[Am]`, что
  // перечитывается как аккорд `[Am`. Но если скобка там уже была — строка пришла
  // такой из импорта, — правку разрешаем: иначе сломанную строку нечем починить,
  // ведь любое нажатие оставляет скобку на месте и отвергается. Хуже не станет:
  // аккорды в такую строку всё равно не ставятся, а сериализация её не трогает.
  if (next.includes("[") && !hasLiteralOpenBracket(before.text)) {
    return reject(content, "text-has-bracket");
  }

  // Текст, начинающийся с # или {, парсер прочитает как секцию или директиву, и
  // строка со словами молча исчезнет из песни. Аккорд в начале строки её на деле
  // прикрывает (`[G]# Припев` остаётся лирикой), но правило «то же самое то
  // разрешено, то нет» объяснить человеку нечем — поэтому отказ всегда.
  if (/^\s*[#{]/.test(next)) return reject(content, "text-is-directive");

  // Строка без слов, но с аккордами — это проигрыш, а он рисуется рядом чипов без
  // поля ввода. Стерев последнюю букву, человек остался бы без каретки и без
  // клавиатуры посреди набора, да ещё и с непонятно откуда взявшимся проигрышем.
  // Пустая строка без аккордов при этом разрешена: с неё начинается новая строка песни.
  if (!next && before.chords.length > 0) return reject(content, "line-keeps-chords");

  const chords = remapChordOffsets(before.text, next, before.chords);

  return {
    content: replaceLine(content, lineIndex, serializeLyricLine({ chords, text: next })),
    caretAt: wordRangeAt(next, commonPrefix(before.text, next)).from,
    rejected: null,
  };
}

/** Переименовывает секцию (`# Куплет`). */
export function setSectionTitle(
  content: string,
  lineIndex: number,
  title: string,
): TextEditResult {
  const raw = readLine(content, lineIndex);
  if (raw === null) return reject(content, "line-not-found");
  if (classifyLine(raw).type !== "section") return reject(content, "not-a-section");

  const next = serializeSectionLine(title);
  if (next === null) return reject(content, "empty-title");

  return {
    content: replaceLine(content, lineIndex, next),
    caretAt: next.length - 2,
    rejected: null,
  };
}
