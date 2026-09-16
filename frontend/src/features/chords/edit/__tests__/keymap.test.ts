import { describe, expect, it } from "vitest";

import type { EditorMode } from "@/features/chords/edit/editorState";
import { keyIntent, type KeyPress } from "@/features/chords/edit/keymap";

const CARET: EditorMode = { kind: "caret", lineIndex: 2, at: 0 };
const CHORD: EditorMode = { kind: "chord", selection: { lineIndex: 2, chordIndex: 0 } };

function press(key: string, extra: Partial<KeyPress> = {}): KeyPress {
  return {
    key,
    code: "",
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...extra,
  };
}

describe("keyIntent", () => {
  it("стрелка водит маркер, а на выбранном аккорде сдвигает его", () => {
    expect(keyIntent(press("ArrowRight"), CARET, "D")).toEqual({
      kind: "action",
      action: { type: "caretStep", delta: 1 },
    });
    expect(keyIntent(press("ArrowLeft"), CHORD, "D")).toEqual({
      kind: "action",
      action: { type: "nudge", delta: -1, granularity: "char" },
    });
  });

  it("Shift переводит сдвиг на слово", () => {
    expect(keyIntent(press("ArrowRight", { shiftKey: true }), CHORD, "D")).toEqual({
      kind: "action",
      action: { type: "nudge", delta: 1, granularity: "word" },
    });
  });

  it("удаляет только выбранный аккорд", () => {
    expect(keyIntent(press("Delete"), CHORD, "D")).toEqual({
      kind: "action",
      action: { type: "remove" },
    });
    expect(keyIntent(press("Delete"), CARET, "D")).toBeNull();
  });

  it("цифра ставит ступень тональности", () => {
    expect(keyIntent(press("2"), CARET, "D")).toEqual({
      kind: "action",
      action: { type: "pickChord", chord: "G" },
    });
    expect(keyIntent(press("4"), CARET, "D")).toEqual({
      kind: "action",
      action: { type: "pickChord", chord: "Bm" },
    });
  });

  it("цифры вне ступеней ничего не делают", () => {
    expect(keyIntent(press("8"), CARET, "D")).toBeNull();
    expect(keyIntent(press("0"), CARET, "D")).toBeNull();
  });

  it("латинская нота открывает ввод имени аккорда", () => {
    expect(keyIntent(press("f", { code: "KeyF" }), CARET, "D")).toEqual({
      kind: "typeChord",
      initial: "F",
    });
  });

  it("нота набирается и в русской раскладке — по физической клавише", () => {
    // Клавиша «A» в русской раскладке отдаёт «ф», но `code` остаётся KeyA.
    expect(keyIntent(press("ф", { code: "KeyA" }), CARET, "D")).toEqual({
      kind: "typeChord",
      initial: "A",
    });
  });

  it("Enter открывает правку текста, Esc отменяет", () => {
    expect(keyIntent(press("Enter"), CARET, "D")).toEqual({ kind: "editText" });
    expect(keyIntent(press("Escape"), CHORD, "D")).toEqual({
      kind: "action",
      action: { type: "cancel" },
    });
  });

  it("сочетания с модификаторами отдаёт браузеру", () => {
    expect(keyIntent(press("z", { code: "KeyZ", metaKey: true }), CHORD, "D")).toBeNull();
    expect(keyIntent(press("a", { code: "KeyA", ctrlKey: true }), CARET, "D")).toBeNull();
  });

  it("на чужие клавиши не реагирует", () => {
    expect(keyIntent(press("Tab", { code: "Tab" }), CARET, "D")).toBeNull();
    expect(keyIntent(press("я", { code: "KeyZ" }), CARET, "D")).toBeNull();
    expect(keyIntent(press(" ", { code: "Space" }), CARET, "D")).toBeNull();
  });
});
