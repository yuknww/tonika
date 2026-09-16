import { describe, expect, it } from "vitest";

import {
  buildChordPalette,
  chromaticRoots,
  diatonicChords,
  usedChords,
} from "@/features/chords/edit/palette";

const names = (items: { chord: string }[]) => items.map((item) => item.chord);

describe("diatonicChords", () => {
  it("мажор: порядок по полезности, а не по гамме", () => {
    expect(names(diatonicChords("D"))).toEqual(["D", "G", "A", "Bm", "Em", "F#m", "C#dim"]);
    expect(names(diatonicChords("G"))).toEqual(["G", "C", "D", "Em", "Am", "Bm", "F#dim"]);
  });

  it("минор включает мажорную доминанту — без неё worship не играется", () => {
    expect(names(diatonicChords("Am"))).toEqual(["Am", "Dm", "Em", "F", "G", "C", "E7"]);
  });

  it("держит энгармонику: в F бемоли, а не диезы", () => {
    const inF = names(diatonicChords("F"));
    expect(inF).toContain("Bb");
    expect(inF.join(" ")).not.toContain("#");
  });

  it("бемольный минор тоже бемольный", () => {
    expect(names(diatonicChords("Dm"))).toEqual(["Dm", "Gm", "Am", "Bb", "C", "F", "A7"]);
  });

  it("нераспознанная тональность падает к C и не бросает", () => {
    expect(() => diatonicChords("Hm")).not.toThrow();
    expect(names(diatonicChords("Hm"))[0]).toBe("C");
    expect(names(diatonicChords(null))[0]).toBe("C");
  });
});

describe("usedChords", () => {
  const song = [
    "{key: D}",
    "# Куплет",
    "[D]Раз [G]два [D]три",
    "[Asus4]Четыре [D]пять",
    "[Hm]мусор",
  ].join("\n");

  it("сортирует по частоте, при равной — по первому появлению", () => {
    expect(names(usedChords(song))).toEqual(["D", "G", "Asus4"]);
  });

  it("считает использования", () => {
    expect(usedChords(song)[0]).toEqual({ chord: "D", degree: "×3" });
  });

  it("выбрасывает нераспознанные токены", () => {
    expect(names(usedChords(song))).not.toContain("Hm");
  });

  it("на песне без аккордов пусто", () => {
    expect(usedChords("# Куплет\nПросто слова")).toEqual([]);
  });
});

describe("buildChordPalette", () => {
  it("не показывает один аккорд в двух рядах", () => {
    const groups = buildChordPalette("D", "[D]Раз [Asus4]два");
    const all = groups.flatMap((group) => names(group.chords));

    expect(new Set(all).size).toBe(all.length);
    expect(groups.map((group) => group.id)).toEqual(["diatonic", "used"]);
    expect(names(groups[1]!.chords)).toEqual(["Asus4"]);
  });

  it("ряд «В песне» не появляется, когда всё уже в первом ряду", () => {
    const groups = buildChordPalette("D", "[D]Раз [G]два");
    expect(groups.map((group) => group.id)).toEqual(["diatonic"]);
  });

  it("подписывает первый ряд тональностью", () => {
    expect(buildChordPalette("Bb", "")[0]!.label).toBe("В Bb");
  });
});

describe("chromaticRoots", () => {
  it("двенадцать корней в раскладке тональности, порядком от C", () => {
    expect(names(chromaticRoots("D"))).toEqual(
      ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
    );
    expect(names(chromaticRoots("F"))).toContain("Bb");
  });
});
