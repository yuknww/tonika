import { describe, expect, it } from "vitest";

import { SHARP_NOTES, semitonesBetween, shiftKey } from "@/features/chords/notes";
import { transposeChord } from "@/features/chords/transpose";

describe("semitonesBetween", () => {
  it("G → A = +2", () => {
    expect(semitonesBetween("G", "A")).toBe(2);
  });

  it("G → F = -2", () => {
    expect(semitonesBetween("G", "F")).toBe(-2);
  });
});

describe("транспонирование во все 12 тональностей", () => {
  it("идемпотентно туда-обратно", () => {
    for (let i = 0; i < 12; i += 1) {
      const target = SHARP_NOTES[i]!;
      const transposed = transposeChord("G", i, target);
      const back = transposeChord(transposed, -i, "G");
      expect(back).toBe("G");
    }
  });
});

describe("shiftKey", () => {
  it("G +1 → G#", () => {
    expect(shiftKey("G", 1)).toBe("G#");
  });

  it("Em -1 → D#m или Ebm", () => {
    const result = shiftKey("Em", -1);
    expect(["D#m", "Ebm"]).toContain(result);
  });
});
