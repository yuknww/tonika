import { describe, expect, it } from "vitest";

import type { EditorMode } from "@/features/chords/edit/editorState";
import { keyIntent, type KeyPress } from "@/features/chords/edit/keymap";

const IDLE: EditorMode = { kind: "idle" };
const CARET: EditorMode = { kind: "caret", lineIndex: 2, at: 0 };
const CHORD: EditorMode = { kind: "chord", selection: { lineIndex: 2, chordIndex: 0 } };

function press(key: string, extra: Partial<KeyPress> = {}): KeyPress {
  return { key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...extra };
}

describe("keyIntent", () => {
  it("на выбранном аккорде стрелка сдвигает его", () => {
    expect(keyIntent(press("ArrowLeft"), CHORD)).toEqual({
      kind: "action",
      action: { type: "nudge", delta: -1, granularity: "char" },
    });
    expect(keyIntent(press("ArrowRight"), CHORD)).toEqual({
      kind: "action",
      action: { type: "nudge", delta: 1, granularity: "char" },
    });
  });

  it("Shift переводит сдвиг на слово", () => {
    expect(keyIntent(press("ArrowRight", { shiftKey: true }), CHORD)).toEqual({
      kind: "action",
      action: { type: "nudge", delta: 1, granularity: "word" },
    });
  });

  it("удаляет только выбранный аккорд", () => {
    expect(keyIntent(press("Delete"), CHORD)).toEqual({
      kind: "action",
      action: { type: "remove" },
    });
    expect(keyIntent(press("Backspace"), CARET)).toBeNull();
  });

  it("Esc снимает выделение в любом режиме", () => {
    for (const mode of [IDLE, CARET, CHORD]) {
      expect(keyIntent(press("Escape"), mode)).toEqual({
        kind: "action",
        action: { type: "cancel" },
      });
    }
  });

  it("в тексте клавиши принадлежат полю ввода, а не редактору", () => {
    // Слова набираются прямо в строке: перехваченная буква ставила бы аккорд
    // вместо того, чтобы напечататься.
    for (const key of ["A", "g", "ф", "1", "7", "ArrowLeft", "Backspace"]) {
      expect(keyIntent(press(key), CARET)).toBeNull();
    }
  });

  it("сочетания с модификаторами отдаём браузеру", () => {
    expect(keyIntent(press("z", { metaKey: true }), CHORD)).toBeNull();
    expect(keyIntent(press("ArrowRight", { ctrlKey: true }), CHORD)).toBeNull();
  });
});
