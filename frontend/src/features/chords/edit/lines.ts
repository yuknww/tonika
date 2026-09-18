/**
 * Построчная хирургия по ChordPro.
 *
 * Правки визуального редактора точечные: переписывается только затронутая строка, всё
 * остальное остаётся байт-в-байт. `split(/\r?\n/)` + `join("\n")` для этого не годится —
 * он молча переписал бы CRLF-файл целиком, а `parseChordPro` ещё и обрезает хвостовые
 * пробелы и понижает регистр имён директив, так что полный round-trip нормализовал бы
 * весь текст при каждом тапе.
 *
 * Разделители те же, что у `parseChordPro`: `\r\n` или `\n` (одиночный `\r` — не разделитель).
 */

function lineStarts(content: string): number[] {
  const starts = [0];
  for (let i = 0; i < content.length; i += 1) {
    if (content[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

/** Сколько строк в тексте. Совпадает с `content.split(/\r?\n/).length`. */
export function lineCount(content: string): number {
  return lineStarts(content).length;
}

/** Границы строки `[start, end)` без символов перевода строки, либо `null` вне диапазона. */
export function getLineRange(
  content: string,
  lineIndex: number,
): { start: number; end: number } | null {
  if (!Number.isInteger(lineIndex) || lineIndex < 0) return null;

  const start = lineStarts(content)[lineIndex];
  if (start === undefined) return null;

  const newline = content.indexOf("\n", start);
  let end = newline === -1 ? content.length : newline;
  // `\r` из `\r\n` принадлежит разделителю, а не содержимому строки.
  if (end > start && content[end - 1] === "\r") end -= 1;

  return { start, end };
}

/** Содержимое строки без перевода строки, либо `null` вне диапазона. */
export function readLine(content: string, lineIndex: number): string | null {
  const range = getLineRange(content, lineIndex);
  return range ? content.slice(range.start, range.end) : null;
}

/**
 * Заменяет одну строку, не касаясь остальных.
 *
 * Число строк не меняется, поэтому индексы остаются валидными между составными
 * операциями — на этом держится безопасность межстрочного перемещения аккорда.
 */
export function replaceLine(content: string, lineIndex: number, next: string): string {
  const range = getLineRange(content, lineIndex);
  if (!range) return content;
  return content.slice(0, range.start) + next + content.slice(range.end);
}

/** Перевод строки, принятый в этом тексте. */
function dominantEol(content: string): string {
  return content.includes("\r\n") ? "\r\n" : "\n";
}

/**
 * Куда реально встанет строка, вставленная после указанной.
 *
 * Пустой текст — это ноль строк, хотя `lineCount` считает его одной (у него есть
 * начало, но нет содержимого). Без этой поправки первая же вставка в пустую песню
 * дописывалась бы после несуществующей строки 0 и давала ведущий перевод строки.
 */
export function insertAfterIndex(content: string, afterLineIndex: number): number {
  if (content === "") return 0;
  return Math.max(0, Math.min(afterLineIndex + 1, lineCount(content)));
}

/** Вставляет строку перед указанным индексом; индекс за концом — дописывает в конец. */
export function insertLine(content: string, lineIndex: number, line: string): string {
  if (content === "") return line;

  const total = lineCount(content);
  const eol = dominantEol(content);
  const clamped = Math.max(0, Math.min(lineIndex, total));

  if (clamped >= total) {
    return content + eol + line;
  }

  const range = getLineRange(content, clamped);
  if (!range) return content;
  return content.slice(0, range.start) + line + eol + content.slice(range.start);
}

/** Удаляет строку вместе с её переводом строки. */
export function removeLine(content: string, lineIndex: number): string {
  const range = getLineRange(content, lineIndex);
  if (!range) return content;

  const total = lineCount(content);
  if (total === 1) return "";

  if (lineIndex === total - 1) {
    const previous = getLineRange(content, lineIndex - 1);
    return previous ? content.slice(0, previous.end) : "";
  }

  const nextStart = lineStarts(content)[lineIndex + 1];
  return content.slice(0, range.start) + content.slice(nextStart ?? content.length);
}
