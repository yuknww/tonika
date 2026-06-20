import { indexToNote, noteToIndex, pickSpelling } from "@/features/chords/notes";
import { parseChord, renderChord } from "@/features/chords/parseChord";

/** Транспонирует аккорд на заданное число полутонов с учётом целевой тональности. */
export function transposeChord(
  chord: string,
  semitones: number,
  targetKey: string,
): string {
  const parsed = parseChord(chord);
  if (!parsed) return chord;

  const spelling = pickSpelling(targetKey);
  const newRoot = indexToNote(noteToIndex(parsed.root) + semitones, spelling);

  const transposed: typeof parsed = {
    root: newRoot,
    quality: parsed.quality,
  };

  if (parsed.bass) {
    transposed.bass = indexToNote(noteToIndex(parsed.bass) + semitones, spelling);
  }

  return renderChord(transposed);
}

/** Транспонирует все инлайн-аккорды строки. */
export function transposeInlineChords(
  chords: { chord: string; at: number }[],
  semitones: number,
  targetKey: string,
): { chord: string; at: number }[] {
  return chords.map((item) => ({
    at: item.at,
    chord: transposeChord(item.chord, semitones, targetKey),
  }));
}
