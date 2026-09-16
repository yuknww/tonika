import type { ChordProBlock, InlineChord, ParsedChordPro } from "@/features/chords/types";

// Значение необязательно: `{soc}`, `{eoc}`, `{start_of_chorus}` — обычное дело
// в импортированных файлах. Раньше они не подходили под шаблон и читались как
// строка песни: в листе выглядели обычным текстом, но аккорд в них не вставлялся.
const DIRECTIVE_PATTERN = /^\{([^:}]+)(?::\s*(.*))?\}$/;
const SECTION_PATTERN = /^#\s*(.+)$/;

/** Парсит одну строку ChordPro с инлайн-аккордами в `[...]`. */
export function parseLyricLine(line: string): { chords: InlineChord[]; text: string } {
  const chords: InlineChord[] = [];
  let text = "";
  let i = 0;

  while (i < line.length) {
    if (line[i] === "[") {
      const close = line.indexOf("]", i + 1);
      if (close === -1) {
        text += line.slice(i);
        break;
      }
      chords.push({ chord: line.slice(i + 1, close), at: text.length });
      i = close + 1;
      continue;
    }
    text += line[i];
    i += 1;
  }

  return { chords, text };
}

/**
 * Разбирает одну строку в блок.
 *
 * Ровно один блок на строку — равенство «индекс блока = индекс строки исходника»
 * держит всю построчную правку в редакторе. Раньше оно зависело от того, что в каждой
 * ветке цикла стоял один `push` и один `continue`; теперь это гарантирует сигнатура.
 */
export function classifyLine(rawLine: string): ChordProBlock {
  const line = rawLine.trimEnd();
  const trimmed = line.trim();

  if (!trimmed) return { type: "blank" };

  const directive = DIRECTIVE_PATTERN.exec(trimmed);
  if (directive?.[1]) {
    return {
      type: "directive",
      name: directive[1].trim().toLowerCase(),
      value: directive[2]?.trim() ?? "",
    };
  }

  const section = SECTION_PATTERN.exec(trimmed);
  if (section?.[1]) return { type: "section", title: section[1].trim() };

  const lyric = parseLyricLine(line);
  return { type: "lyric", chords: lyric.chords, text: lyric.text };
}

/** Парсит ChordPro-текст в блоки: директивы, секции, строки с аккордами, пустые строки. */
export function parseChordPro(content: string): ParsedChordPro {
  const blocks: ChordProBlock[] = [];
  let keyFromContent: string | null = null;
  let titleFromContent: string | null = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const block = classifyLine(rawLine);
    blocks.push(block);

    // Директива без значения (`{soc}`) тональность и название не несёт.
    if (block.type === "directive" && block.value) {
      if (block.name === "key") keyFromContent = block.value;
      if (block.name === "title") titleFromContent = block.value;
    }
  }

  return { blocks, keyFromContent, titleFromContent };
}

/** Возвращает первичную тональность: из директивы, затем fallback. */
export function resolveSourceKey(
  parsed: ParsedChordPro,
  fallbackKey: string | null | undefined,
): string {
  return parsed.keyFromContent ?? fallbackKey ?? "C";
}
