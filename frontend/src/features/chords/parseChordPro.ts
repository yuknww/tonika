import type { ChordProBlock, InlineChord, ParsedChordPro } from "@/features/chords/types";

const DIRECTIVE_PATTERN = /^\{([^:}]+):\s*(.+)\}$/;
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

/** Парсит ChordPro-текст в блоки: директивы, секции, строки с аккордами, пустые строки. */
export function parseChordPro(content: string): ParsedChordPro {
  const blocks: ChordProBlock[] = [];
  let keyFromContent: string | null = null;
  let titleFromContent: string | null = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trimEnd();

    if (!line.trim()) {
      blocks.push({ type: "blank" });
      continue;
    }

    const directive = DIRECTIVE_PATTERN.exec(line.trim());
    if (directive?.[1] && directive[2]) {
      const name = directive[1].trim().toLowerCase();
      const value = directive[2].trim();
      blocks.push({ type: "directive", name, value });
      if (name === "key") keyFromContent = value;
      if (name === "title") titleFromContent = value;
      continue;
    }

    const section = SECTION_PATTERN.exec(line.trim());
    if (section?.[1]) {
      blocks.push({ type: "section", title: section[1].trim() });
      continue;
    }

    const lyric = parseLyricLine(line);
    blocks.push({ type: "lyric", chords: lyric.chords, text: lyric.text });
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
