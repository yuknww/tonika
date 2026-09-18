export type {
  ChordDisplayMode,
  ChordProBlock,
  InlineChord,
  ParsedChord,
  ParsedChordPro,
} from "@/features/chords/types";

export {
  isValidKey,
  noteToIndex,
  parseKeyRoot,
  pickSpelling,
  semitonesBetween,
  safeKey,
  shiftKey,
  SHARP_NOTES,
  FLAT_NOTES,
} from "@/features/chords/notes";
export { parseChord, renderChord } from "@/features/chords/parseChord";
export {
  classifyLine,
  parseChordPro,
  parseLyricLine,
  resolveSourceKey,
} from "@/features/chords/parseChordPro";
export { chordToNashville, inlineChordsToNashville } from "@/features/chords/nashville";
export { transposeChord, transposeInlineChords } from "@/features/chords/transpose";
export { renderChordPro, transformBlocks } from "@/features/chords/transform";

export type { ChordCell, ChordRef, LineCell } from "@/features/chords/chordWords";
export { buildChordWords, buildLineCells } from "@/features/chords/chordWords";
export { chordLineTypography } from "@/features/chords/lineStyles";

/** Публичное API визуального редактора аккордов. */
export type {
  ChordEditRejection,
  ChordEditResult,
  ChordSelection,
  ChordTarget,
} from "@/features/chords/edit/chordOps";
export type {
  EditorAction,
  EditorMode,
  EditorState,
  EditorStep,
} from "@/features/chords/edit/editorState";
export type { ChordEditRejection as ChordEditRejectionKind } from "@/features/chords/edit/rejections";
export { REJECTION_TEXT } from "@/features/chords/edit/rejections";
export { keyIntent, type KeyIntent, type KeyPress } from "@/features/chords/edit/keymap";
export {
  caretTextAt,
  remapChordOffsets,
  setLineText,
  setSectionTitle,
  type EditableLineText,
  type TextEditResult,
} from "@/features/chords/edit/textEdit";
export {
  insertPart,
  SECTION_PRESETS,
  serializeSectionLine,
  type PartInsertion,
  type PartKind,
} from "@/features/chords/edit/insertParts";
export { editorStep, initialEditorState } from "@/features/chords/edit/editorState";
export { useChordEditor } from "@/features/chords/edit/useChordEditor";
export { EditableChordProSheet } from "@/features/chords/edit/EditableChordProSheet";
export { ChordPaletteBar } from "@/features/chords/edit/ChordPaletteBar";
export {
  buildChordPalette,
  chromaticRoots,
  diatonicChords,
  usedChords,
} from "@/features/chords/edit/palette";
export { applyQuality, CHORD_QUALITIES, isValidChord } from "@/features/chords/edit/chordTokens";
