import type { ChordDisplayMode, ChordProBlock, ParsedChordPro } from "@/features/chords/types";
import { inlineChordsToNashville } from "@/features/chords/nashville";
import { semitonesBetween } from "@/features/chords/notes";
import { parseChordPro, resolveSourceKey } from "@/features/chords/parseChordPro";
import { transposeInlineChords } from "@/features/chords/transpose";

export interface RenderOptions {
  sourceKey: string;
  targetKey: string;
  displayMode: ChordDisplayMode;
}

/** Применяет транспонирование и режим отображения к распарсенному ChordPro. */
export function transformBlocks(
  parsed: ParsedChordPro,
  options: RenderOptions,
): ChordProBlock[] {
  const semitones = semitonesBetween(options.sourceKey, options.targetKey);

  return parsed.blocks.map((block) => {
    if (block.type !== "lyric") return block;

    let chords = block.chords;
    if (semitones !== 0) {
      chords = transposeInlineChords(chords, semitones, options.targetKey);
    }
    if (options.displayMode === "nashville") {
      chords = inlineChordsToNashville(chords, options.targetKey);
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
  const sourceKey = resolveSourceKey(parsed, options.fallbackKey);
  const blocks = transformBlocks(parsed, {
    sourceKey,
    targetKey: options.targetKey,
    displayMode: options.displayMode,
  });
  return { blocks, sourceKey };
}

export { parseChordPro, resolveSourceKey };
