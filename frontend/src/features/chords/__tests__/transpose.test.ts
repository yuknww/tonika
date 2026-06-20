import { describe, expect, it } from "vitest";

import { parseChord, renderChord } from "@/features/chords/parseChord";
import { transposeChord } from "@/features/chords/transpose";

describe("parseChord", () => {
  it("разбирает мажорный аккорд", () => {
    expect(parseChord("G")).toEqual({ root: "G", quality: "" });
  });

  it("разбирает минорный с quality", () => {
    expect(parseChord("Em7")).toEqual({ root: "E", quality: "m7" });
  });

  it("разбирает slash-аккорд", () => {
    expect(parseChord("C/E")).toEqual({ root: "C", quality: "", bass: "E" });
  });

  it("разбирает сложный аккорд", () => {
    expect(parseChord("F#sus4")).toEqual({ root: "F#", quality: "sus4" });
  });

  it("собирает обратно", () => {
    const parsed = parseChord("Dsus4/B");
    expect(parsed && renderChord(parsed)).toBe("Dsus4/B");
  });
});

describe("transposeChord", () => {
  it("транспонирует G на +2 в A", () => {
    expect(transposeChord("G", 2, "A")).toBe("A");
  });

  it("транспонирует slash C/E на +2 в D/F#", () => {
    expect(transposeChord("C/E", 2, "D")).toBe("D/F#");
  });

  it("в тональности F использует Bb, не A#", () => {
    expect(transposeChord("A", 1, "F")).toBe("Bb");
  });

  it("идемпотентно туда-обратно для G", () => {
    const up = transposeChord("G", 2, "A");
    const back = transposeChord(up, -2, "G");
    expect(back).toBe("G");
  });

  it("сохраняет quality при транспонировании", () => {
    expect(transposeChord("Em7", 2, "A")).toBe("F#m7");
  });
});
