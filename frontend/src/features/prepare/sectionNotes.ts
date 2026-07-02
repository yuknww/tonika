import type { ChordProBlock } from "@/features/chords/types";
import type { PrepViewPreset } from "@/features/prepare/types";

/** Проходит блоки и возвращает section_index для каждого блока-секции. */
export function sectionIndexByBlock(blocks: ChordProBlock[]): Map<number, number> {
  const map = new Map<number, number>();
  let sectionIndex = 0;
  blocks.forEach((block, blockIndex) => {
    if (block.type === "section") {
      map.set(blockIndex, sectionIndex);
      sectionIndex += 1;
    }
  });
  return map;
}

/** Готовит блоки под пресет: `chords` оставляет только аккорды, остальные скрывают их или ничего не меняют. */
export function filterBlocksForPreset(
  blocks: ChordProBlock[],
  preset: PrepViewPreset,
): ChordProBlock[] {
  if (preset === "full") return blocks;
  if (preset === "chords") {
    return blocks.map((block) =>
      block.type === "lyric" ? { ...block, text: "" } : block,
    );
  }
  // lyrics и structure — только текст, без аккордов
  return blocks.map((block) =>
    block.type === "lyric" ? { ...block, chords: [] } : block,
  );
}

export interface SectionNavItem {
  section_index: number;
  title: string;
  hasNote: boolean;
}

/** Список секций для sidebar «Структура». */
export function listSections(
  blocks: ChordProBlock[],
  notesByIndex: Map<number, string>,
): SectionNavItem[] {
  const items: SectionNavItem[] = [];
  let sectionIndex = 0;
  for (const block of blocks) {
    if (block.type === "section") {
      items.push({
        section_index: sectionIndex,
        title: block.title,
        hasNote: Boolean(notesByIndex.get(sectionIndex)?.trim()),
      });
      sectionIndex += 1;
    }
  }
  return items;
}
