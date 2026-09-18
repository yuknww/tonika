import { describe, expect, it } from "vitest";

import { readLine } from "@/features/chords/edit/lines";
import {
  editorStep,
  initialEditorState,
  type EditorAction,
  type EditorState,
} from "@/features/chords/edit/editorState";

const SONG = [
  "{key: D}",
  "# Куплет",
  "[D]Мы входим в Божии врата",
  "Для народа Своего",
  "[D] [A] [Bm] [G]",
].join("\n");

/** Прогоняет цепочку действий — весь сценарий проверяется без DOM. */
function run(content: string, actions: EditorAction[], state: EditorState = initialEditorState) {
  let step = { state, content, announce: null as string | null };
  for (const action of actions) {
    step = editorStep(step.state, step.content, action);
  }
  return step;
}

describe("постановка аккорда", () => {
  it("тап по слову ставит маркер, тап по аккорду его ставит", () => {
    const step = run(SONG, [
      { type: "tapText", lineIndex: 3, at: 4 },
      { type: "pickChord", chord: "G" },
    ]);

    expect(readLine(step.content, 3)).toBe("Для [G]народа Своего");
    expect(step.announce).toBe("G поставлен");
  });

  it("маркер сам переходит к следующему слову — отсюда ритм «тап-аккорд»", () => {
    const step = run(SONG, [
      { type: "tapText", lineIndex: 3, at: 0 },
      { type: "pickChord", chord: "D" },
    ]);

    // «Для народа Своего»: следующее слово начинается на 4.
    expect(step.state.mode).toEqual({ kind: "caret", lineIndex: 3, at: 4 });
  });

  it("с последнего слова маркер уходит на конец строки", () => {
    const step = run(SONG, [
      { type: "tapText", lineIndex: 3, at: 11 },
      { type: "pickChord", chord: "A" },
    ]);

    expect(step.state.mode.kind).toBe("caret");
    expect(readLine(step.content, 3)).toBe("Для народа [A]Своего");
  });

  it("без выбранного места объясняет, чего не хватает", () => {
    const step = run(SONG, [{ type: "pickChord", chord: "G" }]);

    expect(step.content).toBe(SONG);
    expect(step.announce).toBe("Сначала выберите место в строке");
  });

  it("мусорный аккорд отвергает с объяснением, как исправить", () => {
    const step = run(SONG, [
      { type: "tapText", lineIndex: 3, at: 0 },
      { type: "pickChord", chord: "Hm" },
    ]);

    expect(step.content).toBe(SONG);
    expect(step.announce).toContain("латинская нота");
  });
});

describe("правка выбранного аккорда", () => {
  const select: EditorAction = { type: "tapChord", selection: { lineIndex: 2, chordIndex: 0 } };

  it("тап по чипу выбирает аккорд и называет его", () => {
    const step = run(SONG, [select]);

    expect(step.state.mode).toEqual({ kind: "chord", selection: { lineIndex: 2, chordIndex: 0 } });
    expect(step.announce).toBe("Выбран D");
  });

  it("выбранный аккорд заменяется, а не ставится второй", () => {
    const step = run(SONG, [select, { type: "pickChord", chord: "Bm" }]);

    expect(readLine(step.content, 2)).toBe("[Bm]Мы входим в Божии врата");
    expect(step.announce).toBe("Заменён на Bm");
  });

  it("сдвиг сообщает направление и держит выделение", () => {
    const step = run(SONG, [select, { type: "nudge", delta: 1 }]);

    expect(readLine(step.content, 2)).toBe("М[D]ы входим в Божии врата");
    expect(step.announce).toBe("D сдвинут вправо");
    expect(step.state.mode.kind).toBe("chord");
  });

  it("на границе строки говорит «дальше некуда», а не ошибку", () => {
    const step = run(SONG, [select, { type: "nudge", delta: -1 }]);

    expect(step.content).toBe(SONG);
    expect(step.announce).toBe("Дальше некуда");
    expect(step.state.mode.kind).toBe("chord");
  });

  it("удаление гасит выделение", () => {
    const step = run(SONG, [select, { type: "remove" }]);

    expect(readLine(step.content, 2)).toBe("Мы входим в Божии врата");
    expect(step.announce).toBe("D удалён");
    expect(step.state.mode).toEqual({ kind: "idle" });
  });
});

describe("проигрыш", () => {
  const select: EditorAction = { type: "tapChord", selection: { lineIndex: 4, chordIndex: 0 } };

  it("кнопкой меняет аккорды местами", () => {
    const step = run(SONG, [select, { type: "nudge", delta: 1 }]);

    expect(readLine(step.content, 4)).toBe("[A] [D] [Bm] [G]");
    expect(step.announce).toBe("D передвинут вперёд");
  });

  it("перетаскиванием сообщает новую позицию", () => {
    const step = run(SONG, [select, { type: "reorderIntro", slot: 4 }]);

    expect(readLine(step.content, 4)).toBe("[A] [Bm] [G] [D]");
    expect(step.announce).toBe("D на позиции 4");
  });
});

describe("устойчивость", () => {
  it("устаревшее выделение сваливается в idle, а не правит чужой аккорд", () => {
    // Аккорд убрали через вкладку ChordPro, пока он был выбран.
    const external = SONG.replace("[D]Мы входим", "Мы входим");
    const state: EditorState = { mode: { kind: "chord", selection: { lineIndex: 2, chordIndex: 0 } } };
    const step = editorStep(state, external, { type: "nudge", delta: 1 });

    expect(step.content).toBe(external);
    expect(step.state.mode).toEqual({ kind: "idle" });
    expect(step.announce).toBe("Сначала выберите аккорд");
  });

  it("маркер за концом строки прижимается к концу, а не сбрасывает режим", () => {
    // Строку укоротили через вкладку ChordPro, пока маркер стоял в её конце. Сброс
    // здесь стоил бы дороже: при наборе хвостового пробела `at` на символ длиннее
    // текста (пробел обрезается при записи), и поле закрывалось бы посреди слова.
    const external = SONG.replace("Мы входим в Божии врата", "Мы входим");
    const state: EditorState = { mode: { kind: "caret", lineIndex: 2, at: 40 } };
    const step = editorStep(state, external, { type: "pickChord", chord: "G" });

    expect(readLine(step.content, 2)).toBe("[D]Мы входим[G]");
    expect(step.announce).toBe("G поставлен");
  });

  it("маркер в исчезнувшей строке всё-таки сваливается в idle", () => {
    const state: EditorState = { mode: { kind: "caret", lineIndex: 9, at: 0 } };
    const step = editorStep(state, SONG, { type: "pickChord", chord: "G" });

    expect(step.content).toBe(SONG);
    expect(step.state.mode).toEqual({ kind: "idle" });
  });

  it("строка с незакрытой скобкой отправляет во вкладку ChordPro", () => {
    const broken = "Бог [D так";
    const step = run(broken, [
      { type: "tapText", lineIndex: 0, at: 5 },
      { type: "pickChord", chord: "Am" },
    ]);

    expect(step.content).toBe(broken);
    expect(step.announce).toContain("ChordPro");
  });

  it("в директиве маркер не держится, поэтому аккорд туда не встаёт", () => {
    // `{key: D}` — не строка песни: печатать и ставить аккорды там нечего, и маркер
    // сваливается ещё до операции, а не отвергается на записи.
    const step = run(SONG, [
      { type: "tapText", lineIndex: 0, at: 0 },
      { type: "pickChord", chord: "G" },
    ]);

    expect(step.content).toBe(SONG);
    expect(step.state.mode).toEqual({ kind: "idle" });
    expect(step.announce).toBe("Сначала выберите место в строке");
  });

  it("отмена гасит любое выделение", () => {
    const step = run(SONG, [
      { type: "tapChord", selection: { lineIndex: 2, chordIndex: 0 } },
      { type: "cancel" },
    ]);
    expect(step.state.mode).toEqual({ kind: "idle" });
  });

  it("правка слов ставит маркер туда, где стоит каретка поля", () => {
    // Слова правятся посимвольно, и маркер обязан идти за настоящей кареткой:
    // прыжок к началу слова после каждой буквы увёл бы следующий аккорд не туда.
    const step = run(SONG, [
      { type: "setLineText", lineIndex: 3, text: "Для народа Твоего", caretAt: 14 },
    ]);

    expect(readLine(step.content, 3)).toBe("Для народа Твоего");
    expect(step.state.mode).toEqual({ kind: "caret", lineIndex: 3, at: 14 });
    expect(step.announce).toBeNull();
  });
});

describe("строка проигрыша целиком", () => {
  it("добавляется после текущей строки", () => {
    const step = run(SONG, [
      { type: "tapText", lineIndex: 3, at: 0 },
      { type: "addChordLine", chord: "D" },
    ]);

    expect(readLine(step.content, 4)).toBe("[D]");
    expect(step.announce).toBe("Строка аккордов добавлена");
    expect(step.state.mode).toEqual({ kind: "chord", selection: { lineIndex: 4, chordIndex: 0 } });
  });

  it("удаляется, если в ней нет слов", () => {
    const step = run(SONG, [
      { type: "tapChord", selection: { lineIndex: 4, chordIndex: 0 } },
      { type: "removeChordLine" },
    ]);

    expect(step.content.split("\n")).toHaveLength(SONG.split("\n").length - 1);
    expect(step.announce).toBe("Строка удалена");
  });

  it("строку со словами удалить не даёт и объясняет куда идти", () => {
    const step = run(SONG, [
      { type: "tapChord", selection: { lineIndex: 2, chordIndex: 0 } },
      { type: "removeChordLine" },
    ]);

    expect(step.content).toBe(SONG);
    expect(step.announce).toContain("ChordPro");
  });
});
