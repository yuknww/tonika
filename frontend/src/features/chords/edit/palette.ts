import { indexToNote, noteToIndex, parseKeyRoot, pickSpelling, safeKey } from "@/features/chords/notes";
import { parseChordPro } from "@/features/chords/parseChordPro";
import { isValidChord } from "@/features/chords/edit/chordTokens";

/** Аккорд в палитре: имя и подпись ступени (или счётчик использований). */
export interface PaletteChord {
  chord: string;
  degree: string;
}

export interface ChordPaletteGroup {
  id: "diatonic" | "used" | "chromatic";
  label: string;
  chords: PaletteChord[];
}

/** Сколько аккордов песни показываем во втором ряду. */
const USED_LIMIT = 8;

// Порядок — по полезности, а не по гамме: первые четыре чипа должны закрывать
// большинство worship-песен, потому что в ряд на 393px больше и не влезает.
const MAJOR_PLAN: ReadonlyArray<readonly [number, string, string]> = [
  [0, "", "I"],
  [5, "", "IV"],
  [7, "", "V"],
  [9, "m", "vi"],
  [2, "m", "ii"],
  [4, "m", "iii"],
  [11, "dim", "vii°"],
];

// Мажорная доминанта гармонического минора в натуральный набор не входит,
// а используется постоянно — поэтому она здесь есть.
const MINOR_PLAN: ReadonlyArray<readonly [number, string, string]> = [
  [0, "m", "i"],
  [5, "m", "iv"],
  [7, "m", "v"],
  [8, "", "VI"],
  [10, "", "VII"],
  [3, "", "III"],
  [7, "7", "V7"],
];

/** Диатоника тональности с правильной энгармоникой: в F предлагается `Bb`, а не `A#`. */
export function diatonicChords(key: string | null | undefined): PaletteChord[] {
  const resolved = safeKey(key);
  const root = noteToIndex(parseKeyRoot(resolved));
  const spelling = pickSpelling(resolved);
  const plan = /m$/.test(resolved.trim()) ? MINOR_PLAN : MAJOR_PLAN;

  return plan.map(([interval, quality, degree]) => ({
    chord: indexToNote(root + interval, spelling) + quality,
    degree,
  }));
}

/**
 * Аккорды, уже встречающиеся в песне, по убыванию частоты.
 *
 * При правке импорта нужны ровно они: со второго припева попадание близко
 * к стопроцентному, а введённый руками аккорд вне тональности попадает сюда
 * и дальше ставится одним тапом.
 */
export function usedChords(content: string): PaletteChord[] {
  const counts = new Map<string, { count: number; first: number }>();
  let order = 0;

  for (const block of parseChordPro(content).blocks) {
    if (block.type !== "lyric") continue;
    for (const { chord } of block.chords) {
      if (!isValidChord(chord)) continue;
      const entry = counts.get(chord);
      if (entry) {
        entry.count += 1;
      } else {
        counts.set(chord, { count: 1, first: order });
        order += 1;
      }
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].first - b[1].first)
    .slice(0, USED_LIMIT)
    .map(([chord, entry]) => ({ chord, degree: `×${entry.count}` }));
}

/**
 * Двенадцать корней в раскладке тональности, хроматическим порядком от C.
 *
 * Не от тоники: ряд, который вращается при смене тональности, дезориентирует —
 * мышечная память по позициям важнее музыкальной логики порядка.
 */
export function chromaticRoots(key: string | null | undefined): PaletteChord[] {
  const spelling = pickSpelling(safeKey(key));
  return Array.from({ length: 12 }, (_, index) => ({
    chord: indexToNote(index, spelling),
    degree: "",
  }));
}

/** Ряды палитры: диатоника, затем аккорды песни без повторов первого ряда. */
export function buildChordPalette(
  key: string | null | undefined,
  content: string,
): ChordPaletteGroup[] {
  const diatonic = diatonicChords(key);
  const known = new Set(diatonic.map((item) => item.chord));
  const used = usedChords(content).filter((item) => !known.has(item.chord));

  const groups: ChordPaletteGroup[] = [
    { id: "diatonic", label: `В ${safeKey(key)}`, chords: diatonic },
  ];
  if (used.length > 0) {
    groups.push({ id: "used", label: "В песне", chords: used });
  }
  return groups;
}
