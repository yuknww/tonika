import type { EditorAction, EditorMode } from "@/features/chords/edit/editorState";
import { diatonicChords } from "@/features/chords/edit/palette";

/** Что человек имел в виду, нажав клавишу. */
export type KeyIntent =
  | { kind: "action"; action: EditorAction }
  | { kind: "typeChord"; initial: string }
  | { kind: "editText" }
  | null;

/** Нажатие без DOM: только то, от чего зависит раскладка. */
export interface KeyPress {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

const LATIN_NOTE = /^[a-gA-G]$/;
const NOTE_CODE = /^Key([A-G])$/;

/**
 * Латинская нота под нажатой клавишей, независимо от раскладки.
 *
 * Слова песни набираются по-русски, и в русской раскладке `key` отдаёт кириллицу:
 * на клавише «A» приходит «ф». Поэтому запасной путь — `code`, то есть физическая
 * клавиша: на ней написана та же латинская буква, которую музыкант и ищет.
 */
function noteLetter(press: KeyPress): string | null {
  if (LATIN_NOTE.test(press.key)) return press.key.toUpperCase();
  return NOTE_CODE.exec(press.code)?.[1] ?? null;
}

/**
 * Раскладка клавиш редактора — чистая функция, чтобы её можно было проверить.
 *
 * `.tsx`-тесты в проекте не запускаются, а раскладка ровно то место, где ошибку
 * видно только руками: перепутанное направление стрелки или съеденная клавиша.
 */
export function keyIntent(press: KeyPress, mode: EditorMode, versionKey: string): KeyIntent {
  // Сочетания с модификаторами принадлежат браузеру и форме: Cmd+Z, Ctrl+A.
  if (press.ctrlKey || press.metaKey || press.altKey) return null;

  const { key } = press;

  if (key === "Escape") return { kind: "action", action: { type: "cancel" } };
  // Enter — «открыть то, на чём стою». Имя аккорда набирается с буквы A–G,
  // поэтому отдельная клавиша «начать ввод аккорда» была лишней.
  if (key === "Enter") return { kind: "editText" };

  if (key === "ArrowLeft" || key === "ArrowRight") {
    const delta = key === "ArrowRight" ? 1 : -1;
    if (mode.kind !== "chord") return { kind: "action", action: { type: "caretStep", delta } };
    return {
      kind: "action",
      action: { type: "nudge", delta, granularity: press.shiftKey ? "word" : "char" },
    };
  }

  if ((key === "Delete" || key === "Backspace") && mode.kind === "chord") {
    return { kind: "action", action: { type: "remove" } };
  }

  if (/^[1-7]$/.test(key)) {
    const pick = diatonicChords(versionKey)[Number(key) - 1];
    return pick ? { kind: "action", action: { type: "pickChord", chord: pick.chord } } : null;
  }

  const note = noteLetter(press);
  return note ? { kind: "typeChord", initial: note } : null;
}
