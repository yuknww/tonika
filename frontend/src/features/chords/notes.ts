import type { NoteSpelling } from "@/features/chords/types";

export const SHARP_NOTES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

export const FLAT_NOTES = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

const ENHARMONIC: Record<string, number> = {
  C: 0,
  "B#": 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  "E#": 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

/** Бемольные тональности — для выбора раскладки при транспонировании. */
const FLAT_KEYS = new Set([
  "F",
  "Bb",
  "Eb",
  "Ab",
  "Db",
  "Gb",
  "Cb",
  "Dm",
  "Gm",
  "Cm",
  "Fm",
  "Bbm",
  "Ebm",
  "Abm",
]);

/** Индекс ноты в хроматической шкале (0 = C). */
export function noteToIndex(note: string): number {
  const value = ENHARMONIC[note];
  if (value === undefined) {
    throw new Error(`Неизвестная нота: ${note}`);
  }
  return value;
}

/** Нота по индексу с учётом выбранной раскладки (диезы/бемоли). */
export function indexToNote(index: number, spelling: NoteSpelling): string {
  const normalized = ((index % 12) + 12) % 12;
  const scale = spelling === "flat" ? FLAT_NOTES : SHARP_NOTES;
  return scale[normalized] ?? "C";
}

/** Корневая нота тональности (G из G, Em, F#m). */
export function parseKeyRoot(key: string): string {
  const trimmed = key.trim();
  const match = /^([A-G](?:#|b)?)/.exec(trimmed);
  if (!match?.[1]) {
    throw new Error(`Некорректная тональность: ${key}`);
  }
  return match[1];
}

/** Выбор диезной или бемольной раскладки по целевой тональности. */
export function pickSpelling(targetKey: string): NoteSpelling {
  const root = parseKeyRoot(targetKey);
  const normalized = targetKey.trim();
  if (root.includes("b") || normalized.includes("b")) {
    return "flat";
  }
  if (FLAT_KEYS.has(normalized) || FLAT_KEYS.has(root)) {
    return "flat";
  }
  return "sharp";
}

/** Смещение в полутонах от исходной тональности к целевой. */
export function semitonesBetween(fromKey: string, toKey: string): number {
  const from = noteToIndex(parseKeyRoot(fromKey));
  const to = noteToIndex(parseKeyRoot(toKey));
  let diff = to - from;
  if (diff > 6) diff -= 12;
  if (diff < -6) diff += 12;
  return diff;
}

/** Следующая/предыдущая тональность в хроматической шкале (сохраняет суффикс, напр. m). */
export function shiftKey(key: string, semitones: number): string {
  const root = parseKeyRoot(key);
  const suffix = key.slice(root.length);
  const newIndex = noteToIndex(root) + semitones;
  const preview = indexToNote(newIndex, "sharp") + suffix;
  const spelling = pickSpelling(preview);
  return indexToNote(newIndex, spelling) + suffix;
}
