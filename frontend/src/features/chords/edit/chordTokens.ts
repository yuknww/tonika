import { parseChord, renderChord } from "@/features/chords/parseChord";

/** Модификатор качества для палитры: поверх выбранного корня. */
export interface ChordQuality {
  id: string;
  label: string;
}

/** Качества, которые реально встречаются в worship-репертуаре. */
export const CHORD_QUALITIES: readonly ChordQuality[] = [
  { id: "", label: "маж" },
  { id: "m", label: "m" },
  { id: "7", label: "7" },
  { id: "m7", label: "m7" },
  { id: "maj7", label: "maj7" },
  { id: "sus2", label: "sus2" },
  { id: "sus4", label: "sus4" },
  { id: "dim", label: "dim" },
];

/**
 * Годен ли токен как имя аккорда.
 *
 * Строже `parseChord`: скобки и пробелы отвергаем, иначе сериализация склеит две скобки
 * (`[G]` внутри имени перечитается как аккорд `[G`). Суффикс намеренно не проверяем —
 * перечислить все правильные (`add9`, `6/9`, `maj7#11`) невозможно, а транспонирование
 * работает по корню. То есть контракт здесь «не сломает файл», а не «музыкально осмысленно».
 */
export function isValidChord(token: string): boolean {
  if (token !== token.trim() || token === "") return false;
  if (/[[\]\s]/.test(token)) return false;
  return parseChord(token) !== null;
}

/** Меняет качество аккорда, сохраняя корень и бас: `C/E` + `m` → `Cm/E`. */
export function applyQuality(chord: string, quality: string): string {
  const parsed = parseChord(chord);
  if (!parsed) return chord;

  return renderChord({
    root: parsed.root,
    quality,
    ...(parsed.bass ? { bass: parsed.bass } : {}),
  });
}
