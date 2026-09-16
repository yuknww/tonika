import type { ChordDisplayMode, ChordProBlock, ParsedChordPro } from "@/features/chords/types";
import { inlineChordsToNashville } from "@/features/chords/nashville";
import { isValidKey, safeKey, semitonesBetween } from "@/features/chords/notes";
import { parseChordPro, resolveSourceKey } from "@/features/chords/parseChordPro";
import { transposeInlineChords } from "@/features/chords/transpose";

export interface RenderOptions {
  sourceKey: string;
  targetKey: string;
  displayMode: ChordDisplayMode;
}

/**
 * Применяет транспонирование и режим отображения к распарсенному ChordPro.
 *
 * Тональности пропускаются через `safeKey`: сюда они приходят свободным текстом, а
 * `semitonesBetween` вызывается безусловно — на строчной `g` или немецкой `H` исключение
 * в render гасило весь экран (см. `safeKey`).
 */
export function transformBlocks(
  parsed: ParsedChordPro,
  options: RenderOptions,
): ChordProBlock[] {
  const sourceKey = safeKey(options.sourceKey);
  // Исходная тональность неизвестна — транспонировать не от чего, показываем как есть.
  const targetKey = isValidKey(options.sourceKey)
    ? safeKey(options.targetKey, sourceKey)
    : sourceKey;
  const semitones = semitonesBetween(sourceKey, targetKey);

  return parsed.blocks.map((block) => {
    if (block.type !== "lyric") return block;

    let chords = block.chords;
    if (semitones !== 0) {
      chords = transposeInlineChords(chords, semitones, targetKey);
    }
    if (options.displayMode === "nashville") {
      chords = inlineChordsToNashville(chords, targetKey);
    }

    return { ...block, chords };
  });
}

/** Парсит ChordPro и сразу применяет транспонирование/Nashville. */
export function renderChordPro(
  content: string,
  options: Omit<RenderOptions, "sourceKey"> & { fallbackKey?: string | null },
): { blocks: ChordProBlock[]; sourceKey: string } {
  const parsed = parseChordPro(content);
  const rawSourceKey = resolveSourceKey(parsed, options.fallbackKey);
  const blocks = transformBlocks(parsed, {
    sourceKey: rawSourceKey,
    targetKey: options.targetKey,
    displayMode: options.displayMode,
  });
  // Наружу отдаём уже пригодную тональность: вызывающие подставляют её в поля и подписи.
  return { blocks, sourceKey: safeKey(rawSourceKey) };
}

export { parseChordPro, resolveSourceKey };
