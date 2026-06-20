import type { ParsedChord } from "@/features/chords/types";

const CHORD_PATTERN = /^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/;

/** Разбирает строку аккорда на root, quality и bass. */
export function parseChord(chord: string): ParsedChord | null {
  const trimmed = chord.trim();
  if (!trimmed) return null;

  const match = CHORD_PATTERN.exec(trimmed);
  if (!match?.[1]) return null;

  const quality = match[2] ?? "";
  const bass = match[3];

  return {
    root: match[1],
    quality,
    ...(bass ? { bass } : {}),
  };
}

/** Собирает строку аккорда из частей. */
export function renderChord(parsed: ParsedChord): string {
  let result = parsed.root + parsed.quality;
  if (parsed.bass) {
    result += `/${parsed.bass}`;
  }
  return result;
}
