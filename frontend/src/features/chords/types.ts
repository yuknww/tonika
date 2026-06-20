/** Разобранный аккорд: root + quality + опциональный bass (slash). */

export interface ParsedChord {
  root: string;
  quality: string;
  bass?: string;
}

/** Позиция инлайн-аккорда над строкой текста (в символах/ch). */
export interface InlineChord {
  chord: string;
  at: number;
}

export type ChordProBlock =
  | { type: "directive"; name: string; value: string }
  | { type: "section"; title: string }
  | { type: "lyric"; chords: InlineChord[]; text: string }
  | { type: "blank" };

export interface ParsedChordPro {
  blocks: ChordProBlock[];
  /** Тональность из директивы {key: ...}, если есть. */
  keyFromContent: string | null;
  titleFromContent: string | null;
}

export type ChordDisplayMode = "letters" | "nashville";

export type NoteSpelling = "sharp" | "flat";
