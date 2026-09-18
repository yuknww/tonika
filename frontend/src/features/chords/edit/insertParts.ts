import { insertAfterIndex, insertLine } from "@/features/chords/edit/lines";

/**
 * Вставка частей песни.
 *
 * До этого модуля песня умела только расти строкой аккордов (`insertChordLine`), и
 * собрать её с нуля было нечем: секцию, строку слов и отступ приходилось набирать
 * во вкладке ChordPro. Конструкторов строк в проекте не было ни одного.
 */

/** Что добавляем. Строка аккордов живёт отдельно: там валидируется токен. */
export type PartKind = "section" | "lyric" | "blank";

/** Новый текст и индекс вставленной строки — каретка встаёт по нему. */
export interface PartInsertion {
  content: string;
  lineIndex: number;
}

/** Типовые названия секций: самые частые сверху, дальше — своё название. */
export const SECTION_PRESETS = ["Куплет", "Припев", "Бридж", "Проигрыш", "Кода"] as const;

/**
 * Приводит название секции к строке ChordPro `# Название`.
 *
 * Решётку человек мог набрать и сам — иначе она ушла бы внутрь названия и секция
 * стала бы называться «# Куплет». Пустое название вернуло бы `#`, а такую строку
 * `SECTION_PATTERN` уже не узнаёт: секция молча превратилась бы в слова песни.
 */
export function serializeSectionLine(title: string): string | null {
  const next = title
    .replace(/[\r\n]+/g, " ")
    .replace(/^#+\s*/, "")
    .trim();
  return next ? `# ${next}` : null;
}

/** Строка ChordPro для новой части песни, либо `null` — вставлять нечего. */
function partLine(kind: PartKind, title: string): string | null {
  if (kind === "section") return serializeSectionLine(title);
  // Слова и отступ — одна и та же пустая строка; различает их только то, встаёт
  // ли в неё каретка. Первая набранная буква превращает её в строку песни.
  return "";
}

/**
 * Вставляет часть песни после указанной строки.
 *
 * Индекс возвращаем фактический, а не предполагаемый: вставка меняет число строк,
 * и в пустой песне новая строка встаёт нулевой, а не первой.
 */
export function insertPart(
  content: string,
  afterLineIndex: number,
  kind: PartKind,
  title = "",
): PartInsertion | null {
  const line = partLine(kind, title);
  if (line === null) return null;

  const lineIndex = insertAfterIndex(content, afterLineIndex);
  return { content: insertLine(content, lineIndex, line), lineIndex };
}
