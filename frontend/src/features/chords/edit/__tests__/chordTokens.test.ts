import { describe, expect, it } from "vitest";

import { applyQuality, CHORD_QUALITIES, isValidChord } from "@/features/chords/edit/chordTokens";

describe("isValidChord", () => {
  it("принимает то, что встречается в репертуаре", () => {
    for (const token of ["G", "Em", "F#m7", "C/E", "Dsus4", "Bb", "Gmaj7/B", "A6/9", "Cadd9"]) {
      expect(isValidChord(token), token).toBe(true);
    }
  });

  it("отвергает то, что сломало бы файл или ничего не значит", () => {
    // Скобки критичны: `[G]` внутри имени перечитался бы как аккорд `[G`.
    for (const token of ["", " ", "[G]", "G]", "G[", "G G", " G", "G ", "H", "Hm", "соль", "N.C.", "1"]) {
      expect(isValidChord(token), token).toBe(false);
    }
  });
});

describe("applyQuality", () => {
  it("меняет качество, сохраняя корень и бас", () => {
    expect(applyQuality("G", "m7")).toBe("Gm7");
    expect(applyQuality("Gm", "7")).toBe("G7");
    expect(applyQuality("C/E", "m")).toBe("Cm/E");
    expect(applyQuality("F#m7", "")).toBe("F#");
  });

  it("мусор возвращает как есть, а не портит", () => {
    expect(applyQuality("Hm", "7")).toBe("Hm");
  });

  it("каждое качество даёт годный аккорд", () => {
    for (const quality of CHORD_QUALITIES) {
      expect(isValidChord(applyQuality("G", quality.id)), quality.id).toBe(true);
    }
  });
});
