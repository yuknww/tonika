import { describe, expect, it } from "vitest";

import { buildChordWords, buildLineCells } from "@/features/chords/chordWords";
import { parseLyricLine } from "@/features/chords/parseChordPro";

function cellsFor(raw: string) {
  const line = parseLyricLine(raw);
  return buildLineCells(line.text, line.chords);
}

describe("buildLineCells", () => {
  it("несёт индекс аккорда в массиве строки — это его идентичность при правках", () => {
    const words = cellsFor("[G]Бог так все[D]гда");
    const refs = words.flat().flatMap((cell) => cell.chords);

    expect(refs).toEqual([
      { chord: "G", index: 0, at: 0 },
      { chord: "D", index: 1, at: 11 },
    ]);
  });

  it("держит два аккорда на одном смещении отдельными ссылками", () => {
    const cell = cellsFor("[Dm][C]народа").flat()[0]!;

    expect(cell.chords.map((ref) => ref.chord)).toEqual(["Dm", "C"]);
    expect(cell.chords.map((ref) => ref.index)).toEqual([0, 1]);
  });

  it("даёт каждой ячейке её смещение — по нему целятся тап и драг", () => {
    const cells = cellsFor("Бог так").flat();
    expect(cells.map((cell) => cell.at)).toEqual([0, 4]);
  });

  it("аккорд за концом строки цепляется к последнему слову", () => {
    const words = cellsFor("Он благ[G]");
    const last = words[words.length - 1]!;

    expect(last.map((cell) => cell.text)).toEqual(["благ", ""]);
    expect(last[1]!.chords.map((ref) => ref.chord)).toEqual(["G"]);
  });

  it("не теряет ни одного символа текста", () => {
    for (const raw of ["[G]Бог так все[D]гда", "Без аккордов", "[D] [A]", "конец[Bm]"]) {
      const line = parseLyricLine(raw);
      const joined = buildLineCells(line.text, line.chords)
        .flat()
        .map((cell) => cell.text)
        .join("");
      expect(joined).toBe(line.text);
    }
  });
});

describe("buildChordWords поверх buildLineCells", () => {
  it("склеивает аккорды ячейки пробелом — так их видит режим чтения", () => {
    const words = buildChordWords("народа", [
      { chord: "Dm", at: 0 },
      { chord: "C", at: 0 },
    ]);
    expect(words[0]![0]!.chord).toBe("Dm C");
  });

  it("ячейка без аккорда отдаёт null", () => {
    expect(buildChordWords("Бог", [])[0]![0]!.chord).toBeNull();
  });
});
