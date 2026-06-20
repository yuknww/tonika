import { noteToIndex, parseKeyRoot } from "@/features/chords/notes";
import { parseChord } from "@/features/chords/parseChord";

const MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11];

function buildMajorScale(tonicIndex: number): number[] {
  return MAJOR_INTERVALS.map((interval) => (tonicIndex + interval) % 12);
}

function nashvilleQualitySuffix(quality: string): string {
  if (!quality) return "";
  const lower = quality.toLowerCase();
  if (lower.startsWith("maj")) return quality;
  if (lower.startsWith("m") && !lower.startsWith("maj")) return "m";
  if (lower.includes("dim") || lower.includes("°")) return "°";
  return quality;
}

function formatNashville(degree: number, quality: string): string {
  const suffix = nashvilleQualitySuffix(quality);
  if (suffix === "m" || suffix === "°") {
    return `${degree}${suffix}`;
  }
  if (suffix && suffix !== "m") {
    return `${degree}${suffix}`;
  }
  return String(degree);
}

/** Переводит аккорд в Nashville Number относительно тональности. */
export function chordToNashville(chord: string, key: string): string {
  const parsed = parseChord(chord);
  if (!parsed) return chord;

  const tonic = noteToIndex(parseKeyRoot(key));
  const scale = buildMajorScale(tonic);
  const rootIdx = noteToIndex(parsed.root);

  const degreeIndex = scale.indexOf(rootIdx);
  if (degreeIndex >= 0) {
    return formatNashville(degreeIndex + 1, parsed.quality);
  }

  return nonDiatonicNashville(rootIdx, scale, parsed.quality);
}

function nonDiatonicNashville(
  rootIdx: number,
  scale: number[],
  quality: string,
): string {
  const suffix = nashvilleQualitySuffix(quality);

  for (let i = 0; i < scale.length; i++) {
    const diff = ((rootIdx - scale[i]!) + 12) % 12;
    if (diff === 1) {
      return `b${i + 1}${suffix}`;
    }
    if (diff === 11) {
      return `#${i + 1}${suffix}`;
    }
  }

  return `?${suffix}`;
}

/** Конвертирует инлайн-аккорды строки в Nashville. */
export function inlineChordsToNashville(
  chords: { chord: string; at: number }[],
  key: string,
): { chord: string; at: number }[] {
  return chords.map((item) => ({
    at: item.at,
    chord: chordToNashville(item.chord, key),
  }));
}
