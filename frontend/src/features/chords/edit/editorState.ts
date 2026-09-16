import { buildLineCells } from "@/features/chords/chordWords";
import { parseLyricLine } from "@/features/chords/parseChordPro";
import {
  chordAt,
  insertChord,
  insertChordLine,
  isChordOnlyAt,
  moveChord,
  nudgeChord,
  removeChord,
  removeLineIfChordOnly,
  reorderChordOnly,
  replaceChord,
  type ChordEditResult,
  type ChordSelection,
  type ChordTarget,
} from "@/features/chords/edit/chordOps";
import { lineCount, readLine } from "@/features/chords/edit/lines";
import { REJECTION_TEXT } from "@/features/chords/edit/rejections";
import { insertionTargets, nextTarget, wordRangeAt } from "@/features/chords/edit/targets";
import { setLineText, setSectionTitle, type TextEditResult } from "@/features/chords/edit/textEdit";

/** Что сейчас выбрано: ничего, место вставки или конкретный аккорд. */
export type EditorMode =
  | { kind: "idle" }
  | { kind: "caret"; lineIndex: number; at: number }
  | { kind: "chord"; selection: ChordSelection };

export interface EditorState {
  mode: EditorMode;
}

export type EditorAction =
  | { type: "tapText"; lineIndex: number; at: number }
  | { type: "tapChord"; selection: ChordSelection }
  | { type: "pickChord"; chord: string }
  | { type: "nudge"; delta: 1 | -1; granularity?: "char" | "word" }
  | { type: "moveTo"; target: ChordTarget }
  | { type: "reorderIntro"; slot: number }
  | { type: "remove" }
  | { type: "addChordLine"; chord: string }
  | { type: "removeChordLine" }
  | { type: "caretStep"; delta: 1 | -1 }
  | { type: "setLineText"; lineIndex: number; text: string }
  | { type: "setSectionTitle"; lineIndex: number; title: string }
  | { type: "cancel" };

/**
 * Шаг редактора: новое состояние, новый текст и фраза для `aria-live`.
 *
 * Взаимодействие собрано в чистый редьюсер, потому что `.tsx`-тесты в проекте
 * не запускаются: так весь сценарий проверяется без DOM, а хук остаётся склейкой.
 */
export interface EditorStep {
  state: EditorState;
  content: string;
  announce: string | null;
}

export const initialEditorState: EditorState = { mode: { kind: "idle" } };

export function editorStep(
  state: EditorState,
  content: string,
  action: EditorAction,
): EditorStep {
  // Выделение могло устареть: текст правили через вкладку ChordPro или отменили правку.
  // Тогда сваливаемся в idle, а не правим чужой аккорд.
  const mode = revalidate(state.mode, content);

  switch (action.type) {
    case "cancel":
      return { state: { mode: { kind: "idle" } }, content, announce: null };

    case "tapText":
      return {
        state: { mode: { kind: "caret", lineIndex: action.lineIndex, at: action.at } },
        content,
        announce: null,
      };

    case "tapChord":
      return {
        state: { mode: { kind: "chord", selection: action.selection } },
        content,
        announce: describeChord(content, action.selection),
      };

    case "caretStep":
      return { state: { mode: stepCaret(mode, content, action.delta) }, content, announce: null };

    case "pickChord":
      return pickChord(mode, content, action.chord);

    case "nudge":
      return applyNudge(mode, content, action.delta, action.granularity ?? "char");

    case "moveTo":
      return applyMove(mode, content, action.target);

    case "reorderIntro":
      return applyReorder(mode, content, action.slot);

    case "remove":
      return applyRemove(mode, content);

    case "addChordLine":
      return applyAddChordLine(mode, content, action.chord);

    case "removeChordLine":
      return applyRemoveChordLine(mode, content);

    case "setLineText":
      return applyLineText(mode, content, action.lineIndex, action.text);

    case "setSectionTitle":
      return applySectionTitle(mode, content, action.lineIndex, action.title);
  }
}

function revalidate(mode: EditorMode, content: string): EditorMode {
  if (mode.kind === "chord") {
    return chordAt(content, mode.selection) ? mode : { kind: "idle" };
  }
  if (mode.kind !== "caret") return mode;

  // Маркер устаревает так же, как выделение: строку могли укоротить во вкладке
  // ChordPro. Смещение за концом строки `insertChord` прижмёт к её концу, а маркер
  // при этом рисуется в начале — показать одно место, а поставить в другое хуже,
  // чем не показать ничего.
  const line = lyricAt(content, mode.lineIndex);
  return line && mode.at <= line.text.length ? mode : { kind: "idle" };
}

function lyricAt(content: string, lineIndex: number) {
  const raw = readLine(content, lineIndex);
  return raw === null ? null : parseLyricLine(raw);
}

function describeChord(content: string, selection: ChordSelection): string | null {
  const chord = chordAt(content, selection);
  return chord ? `Выбран ${chord.chord}` : null;
}

/** Результат операции: либо новое состояние, либо объяснение отказа. */
function settle(
  result: ChordEditResult,
  fallback: EditorMode,
  success: string | null,
): EditorStep {
  if (result.rejected) {
    return { state: { mode: fallback }, content: result.content, announce: REJECTION_TEXT[result.rejected] };
  }
  const mode: EditorMode = result.selection
    ? { kind: "chord", selection: result.selection }
    : { kind: "idle" };
  return { state: { mode }, content: result.content, announce: success };
}

function pickChord(mode: EditorMode, content: string, chord: string): EditorStep {
  if (mode.kind === "chord") {
    const result = replaceChord(content, mode.selection, chord);
    return settle(result, mode, `Заменён на ${chord}`);
  }
  if (mode.kind !== "caret") {
    return { state: { mode }, content, announce: "Сначала выберите место в строке" };
  }

  const result = insertChord(content, { lineIndex: mode.lineIndex, at: mode.at }, chord);
  if (result.rejected) {
    return settle(result, mode, null);
  }
  return {
    state: { mode: advanceCaret(mode, content) },
    content: result.content,
    announce: `${chord} поставлен`,
  };
}

/** После постановки маркер сам переходит к следующему слову — ритм «тап-аккорд». */
function advanceCaret(mode: { lineIndex: number; at: number }, content: string): EditorMode {
  const line = lyricAt(content, mode.lineIndex);
  if (!line) return { kind: "idle" };

  const targets = insertionTargets(buildLineCells(line.text, line.chords), line.text);
  const here = wordRangeAt(line.text, mode.at).from;
  const next = nextTarget(targets, here);

  return next === null
    ? { kind: "idle" }
    : { kind: "caret", lineIndex: mode.lineIndex, at: next };
}

function stepCaret(mode: EditorMode, content: string, delta: 1 | -1): EditorMode {
  if (mode.kind !== "caret") return mode;

  const line = lyricAt(content, mode.lineIndex);
  if (!line) return mode;

  const targets = insertionTargets(buildLineCells(line.text, line.chords), line.text).map((t) => t.at);
  const index = stepIndex(targets, mode.at, delta);

  return { kind: "caret", lineIndex: mode.lineIndex, at: targets[index] ?? mode.at };
}

/**
 * Куда встать после шага стрелкой.
 *
 * Точный тап пальцем даёт смещение внутри слова, а клавиатурные цели — по словам,
 * поэтому текущего смещения в списке может не быть. Тогда шагаем к ближайшей цели
 * по ходу движения: иначе стрелка «вправо» уводила бы маркер в начало строки.
 */
function stepIndex(targets: number[], at: number, delta: 1 | -1): number {
  const last = targets.length - 1;
  const exact = targets.indexOf(at);
  if (exact !== -1) return Math.max(0, Math.min(exact + delta, last));

  if (delta > 0) {
    const ahead = targets.findIndex((target) => target > at);
    return ahead === -1 ? last : ahead;
  }

  let behind = 0;
  targets.forEach((target, index) => {
    if (target < at) behind = index;
  });
  return behind;
}

function applyNudge(
  mode: EditorMode,
  content: string,
  delta: 1 | -1,
  granularity: "char" | "word",
): EditorStep {
  if (mode.kind !== "chord") {
    return { state: { mode }, content, announce: "Сначала выберите аккорд" };
  }

  const before = chordAt(content, mode.selection);
  const result = nudgeChord(content, mode.selection, delta, granularity);
  if (result.content === content && !result.rejected) {
    return { state: { mode }, content, announce: "Дальше некуда" };
  }

  const intro = isChordOnlyAt(content, mode.selection.lineIndex);
  const name = before?.chord ?? "Аккорд";
  const moved = intro
    ? `${name} ${delta > 0 ? "передвинут вперёд" : "передвинут назад"}`
    : `${name} сдвинут ${delta > 0 ? "вправо" : "влево"}`;

  return settle(result, mode, moved);
}

function applyMove(mode: EditorMode, content: string, target: ChordTarget): EditorStep {
  if (mode.kind !== "chord") return { state: { mode }, content, announce: null };

  const before = chordAt(content, mode.selection);
  const result = moveChord(content, mode.selection, target);
  return settle(result, mode, `${before?.chord ?? "Аккорд"} перенесён`);
}

function applyReorder(mode: EditorMode, content: string, slot: number): EditorStep {
  if (mode.kind !== "chord") return { state: { mode }, content, announce: null };

  const before = chordAt(content, mode.selection);
  const result = reorderChordOnly(content, mode.selection, slot);
  if (result.rejected) return settle(result, mode, null);

  const position = (result.selection?.chordIndex ?? 0) + 1;
  return settle(result, mode, `${before?.chord ?? "Аккорд"} на позиции ${position}`);
}

function applyRemove(mode: EditorMode, content: string): EditorStep {
  if (mode.kind !== "chord") {
    return { state: { mode }, content, announce: "Сначала выберите аккорд" };
  }

  const before = chordAt(content, mode.selection);
  const result = removeChord(content, mode.selection);
  return settle(result, mode, `${before?.chord ?? "Аккорд"} удалён`);
}

/** Куда добавить строку аккордов: после текущей, а без выделения — в конец. */
function currentLine(mode: EditorMode): number | null {
  if (mode.kind === "chord") return mode.selection.lineIndex;
  if (mode.kind === "caret") return mode.lineIndex;
  return null;
}

function applyAddChordLine(mode: EditorMode, content: string, chord: string): EditorStep {
  const after = currentLine(mode) ?? lineCount(content) - 1;
  const result = insertChordLine(content, after, chord);
  return settle(result, mode, "Строка аккордов добавлена");
}

function applyRemoveChordLine(mode: EditorMode, content: string): EditorStep {
  const line = currentLine(mode);
  if (line === null) {
    return { state: { mode }, content, announce: "Сначала выберите строку" };
  }

  const result = removeLineIfChordOnly(content, line);
  if (result.rejected === "not-a-lyric-line") {
    return {
      state: { mode },
      content,
      announce: "Строку со словами так не удалить — используйте вкладку «ChordPro»",
    };
  }
  return settle(result, mode, "Строка удалена");
}

/** Общий хвост правок текста: отказ объясняем, выделение не трогаем. */
function settleText(
  result: TextEditResult,
  mode: EditorMode,
  content: string,
  success: EditorStep,
): EditorStep {
  return result.rejected
    ? { state: { mode }, content, announce: REJECTION_TEXT[result.rejected] }
    : success;
}

/**
 * Заменяет слова строки.
 *
 * Выделение аккорда после этого не сохраняем: правка слов пересчитывает смещения и
 * может поменять порядок аккордов в массиве, а значит и их индексы. Ставим маркер
 * туда, где человек правил, — это и подтверждение, и место для следующего аккорда.
 */
function applyLineText(
  mode: EditorMode,
  content: string,
  lineIndex: number,
  text: string,
): EditorStep {
  const result = setLineText(content, lineIndex, text);
  return settleText(result, mode, content, {
    state: { mode: { kind: "caret", lineIndex, at: result.caretAt ?? 0 } },
    content: result.content,
    announce: "Текст строки изменён",
  });
}

function applySectionTitle(
  mode: EditorMode,
  content: string,
  lineIndex: number,
  title: string,
): EditorStep {
  const result = setSectionTitle(content, lineIndex, title);
  return settleText(result, mode, content, {
    state: { mode: { kind: "idle" } },
    content: result.content,
    announce: `Секция переименована в «${title.trim()}»`,
  });
}
