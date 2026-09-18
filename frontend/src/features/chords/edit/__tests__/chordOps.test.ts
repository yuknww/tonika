import { describe, expect, it } from "vitest";

import { readLine } from "@/features/chords/edit/lines";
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
} from "@/features/chords/edit/chordOps";

const SONG = [
  "{key: D}",
  "# Куплет",
  "[D]Мы входим в Божии врата",
  "Для народа Своего",
  "[D] [A] [Bm] [G]",
].join("\n");

const WITH_CHORD = 2;
const NO_CHORDS = 3;
const INTRO = 4;

/** Все строки, кроме указанной, должны остаться байт-в-байт. */
function untouched(before: string, after: string, changed: number): boolean {
  const a = before.split("\n");
  const b = after.split("\n");
  if (a.length !== b.length) return false;
  return a.every((line, index) => index === changed || line === b[index]);
}

describe("insertChord", () => {
  it("ставит аккорд на смещение и меняет только свою строку", () => {
    const result = insertChord(SONG, { lineIndex: NO_CHORDS, at: 4 }, "G");

    expect(result.rejected).toBeNull();
    expect(readLine(result.content, NO_CHORDS)).toBe("Для [G]народа Своего");
    expect(result.selection).toEqual({ lineIndex: NO_CHORDS, chordIndex: 0 });
    expect(untouched(SONG, result.content, NO_CHORDS)).toBe(true);
  });

  it("сдвигает индекс уже стоящего аккорда и не трогает его смещение", () => {
    const first = insertChord(SONG, { lineIndex: NO_CHORDS, at: 4 }, "G");
    const second = insertChord(first.content, { lineIndex: NO_CHORDS, at: 0 }, "A");

    expect(readLine(second.content, NO_CHORDS)).toBe("[A]Для [G]народа Своего");
    expect(second.selection).toEqual({ lineIndex: NO_CHORDS, chordIndex: 0 });
    // G переехал с индекса 0 на 1, но остался на смещении 4.
    expect(chordAt(second.content, { lineIndex: NO_CHORDS, chordIndex: 1 })).toEqual({
      chord: "G",
      at: 4,
    });
  });

  it("два тапа в одно место дают порядок тапов", () => {
    const first = insertChord(SONG, { lineIndex: NO_CHORDS, at: 4 }, "Dm");
    const second = insertChord(first.content, { lineIndex: NO_CHORDS, at: 4 }, "C");

    expect(readLine(second.content, NO_CHORDS)).toBe("Для [Dm][C]народа Своего");
    expect(second.selection).toEqual({ lineIndex: NO_CHORDS, chordIndex: 1 });
  });

  it("принимает нулевое смещение и прижимает смещение за концом строки", () => {
    expect(readLine(insertChord(SONG, { lineIndex: NO_CHORDS, at: 0 }, "G").content, NO_CHORDS))
      .toBe("[G]Для народа Своего");
    expect(readLine(insertChord(SONG, { lineIndex: NO_CHORDS, at: 999 }, "G").content, NO_CHORDS))
      .toBe("Для народа Своего[G]");
  });

  it("отвергает мусорный токен и скобки, не тронув текст", () => {
    for (const token of ["Hm", "", " G", "[G]", "N.C."]) {
      const result = insertChord(SONG, { lineIndex: NO_CHORDS, at: 0 }, token);
      expect(result.rejected).toBe("invalid-chord");
      expect(result.content).toBe(SONG);
    }
  });

  it("отвергает строку с незакрытой скобкой", () => {
    const broken = "Бог [D так";
    const result = insertChord(broken, { lineIndex: 0, at: 5 }, "Am");

    expect(result.rejected).toBe("literal-bracket");
    expect(result.content).toBe(broken);
  });

  it("отвергает директиву и заголовок секции", () => {
    expect(insertChord(SONG, { lineIndex: 0, at: 0 }, "G").rejected).toBe("not-a-lyric-line");
    expect(insertChord(SONG, { lineIndex: 1, at: 0 }, "G").rejected).toBe("not-a-lyric-line");
  });

  it("отвергает строку вне диапазона", () => {
    expect(insertChord(SONG, { lineIndex: 99, at: 0 }, "G").rejected).toBe("line-not-found");
  });
});

describe("replaceChord и removeChord", () => {
  it("замена сохраняет смещение", () => {
    const result = replaceChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 }, "Bm7");

    expect(readLine(result.content, WITH_CHORD)).toBe("[Bm7]Мы входим в Божии врата");
    expect(result.selection).toEqual({ lineIndex: WITH_CHORD, chordIndex: 0 });
  });

  it("удаление последнего аккорда оставляет обычную строку текста", () => {
    const result = removeChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 });

    expect(readLine(result.content, WITH_CHORD)).toBe("Мы входим в Божии врата");
    expect(result.selection).toBeNull();
    expect(untouched(SONG, result.content, WITH_CHORD)).toBe(true);
  });

  it("отвергает выделение, которого больше нет", () => {
    expect(removeChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 7 }).rejected).toBe("no-chord");
    expect(replaceChord(SONG, { lineIndex: NO_CHORDS, chordIndex: 0 }, "G").rejected)
      .toBe("no-chord");
  });

  it("опустевший проигрыш остаётся пустой строкой, а не удаляется", () => {
    const intro = "# Проигрыш\n[D]\nСлова";
    const result = removeChord(intro, { lineIndex: 1, chordIndex: 0 });

    expect(readLine(result.content, 1)).toBe("");
    expect(result.content.split("\n")).toHaveLength(3);
    expect(readLine(result.content, 2)).toBe("Слова");
  });
});

describe("moveChord", () => {
  it("переносит внутри строки и возвращает новый индекс", () => {
    const result = moveChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 }, {
      lineIndex: WITH_CHORD,
      at: 3,
    });

    expect(readLine(result.content, WITH_CHORD)).toBe("Мы [D]входим в Божии врата");
    expect(result.selection).toEqual({ lineIndex: WITH_CHORD, chordIndex: 0 });
  });

  it("переносит в другую строку, не меняя их число", () => {
    const result = moveChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 }, {
      lineIndex: NO_CHORDS,
      at: 4,
    });

    expect(readLine(result.content, WITH_CHORD)).toBe("Мы входим в Божии врата");
    expect(readLine(result.content, NO_CHORDS)).toBe("Для [D]народа Своего");
    expect(result.selection).toEqual({ lineIndex: NO_CHORDS, chordIndex: 0 });
    expect(result.content.split("\n")).toHaveLength(SONG.split("\n").length);
  });

  it("не теряет аккорд, если в целевую строку писать нельзя", () => {
    // Строка 0 — директива `{key: D}`, вставка туда запрещена. Раньше аккорд
    // успевали удалить до отказа вставки, и он исчезал насовсем.
    const result = moveChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 }, {
      lineIndex: 0,
      at: 0,
    });

    expect(result.rejected).toBe("not-a-lyric-line");
    expect(result.content).toBe(SONG);
  });

  it("сброс на занятое смещение оставляет оба аккорда адресуемыми", () => {
    const two = insertChord(SONG, { lineIndex: NO_CHORDS, at: 4 }, "G").content;
    const moved = moveChord(two, { lineIndex: NO_CHORDS, chordIndex: 0 }, {
      lineIndex: NO_CHORDS,
      at: 4,
    });

    expect(readLine(moved.content, NO_CHORDS)).toBe("Для [G]народа Своего");
    expect(chordAt(moved.content, moved.selection!)).toEqual({ chord: "G", at: 4 });
  });
});

describe("nudgeChord", () => {
  it("сдвигает на символ", () => {
    const result = nudgeChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 }, 1);
    expect(readLine(result.content, WITH_CHORD)).toBe("М[D]ы входим в Божии врата");
  });

  it("на границе строки это идемпотентный no-op, а не ошибка", () => {
    const selection = { lineIndex: WITH_CHORD, chordIndex: 0 };
    const result = nudgeChord(SONG, selection, -1);

    expect(result.rejected).toBeNull();
    expect(result.content).toBe(SONG);
    expect(result.selection).toEqual(selection);
  });

  it("сдвигает по словам", () => {
    const result = nudgeChord(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 }, 1, "word");
    expect(readLine(result.content, WITH_CHORD)).toBe("Мы [D]входим в Божии врата");
  });
});

describe("строка без слов", () => {
  it("опознаётся как проигрыш", () => {
    expect(isChordOnlyAt(SONG, INTRO)).toBe(true);
    expect(isChordOnlyAt(SONG, WITH_CHORD)).toBe(false);
  });

  it("кнопкой меняет аккорд с соседом и пересобирает слоты", () => {
    const result = nudgeChord(SONG, { lineIndex: INTRO, chordIndex: 0 }, 1);

    expect(readLine(result.content, INTRO)).toBe("[A] [D] [Bm] [G]");
    expect(result.selection).toEqual({ lineIndex: INTRO, chordIndex: 1 });
  });

  it("на краю проигрыша кнопка ничего не делает", () => {
    const selection = { lineIndex: INTRO, chordIndex: 0 };
    expect(nudgeChord(SONG, selection, -1).content).toBe(SONG);
    expect(nudgeChord(SONG, { lineIndex: INTRO, chordIndex: 3 }, 1).content).toBe(SONG);
  });

  it("перетаскиванием переносит аккорд в начало", () => {
    const result = reorderChordOnly(SONG, { lineIndex: INTRO, chordIndex: 3 }, 0);

    expect(readLine(result.content, INTRO)).toBe("[G] [D] [A] [Bm]");
    expect(result.selection).toEqual({ lineIndex: INTRO, chordIndex: 0 });
  });

  it("перетаскиванием переносит аккорд в конец", () => {
    const result = reorderChordOnly(SONG, { lineIndex: INTRO, chordIndex: 0 }, 4);

    expect(readLine(result.content, INTRO)).toBe("[A] [Bm] [G] [D]");
    expect(result.selection).toEqual({ lineIndex: INTRO, chordIndex: 3 });
  });

  it("перестановка не задевает остальные строки", () => {
    const result = reorderChordOnly(SONG, { lineIndex: INTRO, chordIndex: 0 }, 4);
    expect(untouched(SONG, result.content, INTRO)).toBe(true);
  });

  it("отвергает перестановку в строке со словами", () => {
    expect(reorderChordOnly(SONG, { lineIndex: WITH_CHORD, chordIndex: 0 }, 1).rejected)
      .toBe("no-chord");
  });
});

describe("строки целиком", () => {
  it("добавляет строку аккордов после указанной и сдвигает индексы ниже", () => {
    const result = insertChordLine(SONG, WITH_CHORD, "D");

    expect(result.rejected).toBeNull();
    expect(readLine(result.content, WITH_CHORD + 1)).toBe("[D]");
    // Строка, что была третьей, стала четвёртой — поэтому выделение берётся из результата.
    expect(readLine(result.content, NO_CHORDS + 1)).toBe("Для народа Своего");
    expect(result.selection).toEqual({ lineIndex: WITH_CHORD + 1, chordIndex: 0 });
    expect(result.content.split("\n")).toHaveLength(SONG.split("\n").length + 1);
  });

  it("отвергает мусорный аккорд для новой строки", () => {
    expect(insertChordLine(SONG, 0, "Hm").rejected).toBe("invalid-chord");
  });

  it("в пустую песню кладёт строку аккордов нулевой, а не первой", () => {
    const result = insertChordLine("", 0, "C");

    expect(result.content).toBe("[C]");
    expect(result.selection).toEqual({ lineIndex: 0, chordIndex: 0 });
  });

  it("удаляет строку без слов", () => {
    const result = removeLineIfChordOnly(SONG, INTRO);

    expect(result.rejected).toBeNull();
    expect(result.content.split("\n")).toHaveLength(SONG.split("\n").length - 1);
    expect(result.content).not.toContain("[Bm]");
  });

  it("не удаляет строку со словами: слова потерялись бы молча", () => {
    const result = removeLineIfChordOnly(SONG, WITH_CHORD);

    expect(result.rejected).toBe("not-a-lyric-line");
    expect(result.content).toBe(SONG);
  });
});
