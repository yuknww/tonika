import { describe, expect, it } from "vitest";

import { isValidKey, safeKey, SHARP_NOTES, semitonesBetween, shiftKey } from "@/features/chords/notes";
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

describe("safeKey", () => {
  // Тональность приходит свободным текстом, а parseKeyRoot бросает на всём, что не A–G.
  // ErrorBoundary в приложении нет, поэтому такое исключение гасило экран целиком.
  it("пропускает распознанные тональности как есть", () => {
    expect(safeKey("G")).toBe("G");
    expect(safeKey("F#m")).toBe("F#m");
    expect(safeKey("Bb")).toBe("Bb");
    expect(safeKey("  A  ")).toBe("A");
  });

  it("подменяет нераспознанные на fallback", () => {
    expect(safeKey("g")).toBe("C");
    expect(safeKey("H")).toBe("C");
    expect(safeKey("Hm")).toBe("C");
    expect(safeKey("Соль")).toBe("C");
    expect(safeKey("")).toBe("C");
    expect(safeKey(null)).toBe("C");
    expect(safeKey(undefined)).toBe("C");
  });

  it("использует переданный fallback, а мусорный fallback заменяет на C", () => {
    expect(safeKey("H", "D")).toBe("D");
    expect(safeKey("H", "нота")).toBe("C");
  });

  it("не бросает ни на одном входе", () => {
    for (const key of ["g", "H", "Hm", "Соль", "", "#", "b", "1"]) {
      expect(() => shiftKey(safeKey(key), 1)).not.toThrow();
    }
  });
});

describe("isValidKey", () => {
  it("отличает разбираемую тональность от мусора", () => {
    expect(isValidKey("Am")).toBe(true);
    expect(isValidKey("Ebm")).toBe(true);
    expect(isValidKey("g")).toBe(false);
    expect(isValidKey("H")).toBe(false);
    expect(isValidKey(null)).toBe(false);
  });
});
