import { describe, expect, it } from "vitest";

import { renderChordPro } from "@/features/chords/transform";

describe("renderChordPro", () => {
  const sample = `{title: Бог так благ}
{key: G}

# Куплет
[G]Бог так благ, Он верен все[D]гда
[Em]Милость Его не конча[C]ется
`;

  it("транспонирует инлайн-аккорды при смене targetKey", () => {
    const original = renderChordPro(sample, {
      fallbackKey: "G",
      targetKey: "G",
      displayMode: "letters",
    });
    const transposed = renderChordPro(sample, {
      fallbackKey: "G",
      targetKey: "G#",
      displayMode: "letters",
    });

    const originalChords = original.blocks
      .filter((b) => b.type === "lyric")
      .flatMap((b) => b.chords.map((c) => c.chord));
    const transposedChords = transposed.blocks
      .filter((b) => b.type === "lyric")
      .flatMap((b) => b.chords.map((c) => c.chord));

    expect(originalChords).toEqual(["G", "D", "Em", "C"]);
    expect(transposedChords).toEqual(["G#", "D#", "Fm", "C#"]);
    expect(transposed.sourceKey).toBe("G");
  });

  it("не бросает на нераспознанной тональности версии и сообщает об этом", () => {
    // Строчная «g» в поле «Тональность версии» раньше гасила весь экран: semitonesBetween
    // вызывается безусловно, а parseKeyRoot принимает только латинские A–G.
    const result = renderChordPro(sample, {
      fallbackKey: "G",
      targetKey: "g",
      displayMode: "letters",
    });

    const chords = result.blocks
      .filter((b) => b.type === "lyric")
      .flatMap((b) => b.chords.map((c) => c.chord));

    expect(chords).toEqual(["G", "D", "Em", "C"]);
  });

  it("не транспонирует, когда не распознана тональность самого контента", () => {
    // {key: Hm} проходит бэкендовую нормализацию насквозь (там правятся только H/H#/Hb).
    // Подменять её на C и транспонировать от C нельзя — это молча переврало бы аккорды.
    const withGermanKey = "{key: Hm}\n[Hm]Строка с [G]аккордами";
    const result = renderChordPro(withGermanKey, {
      fallbackKey: "Hm",
      targetKey: "A",
      displayMode: "letters",
    });

    const chords = result.blocks
      .filter((b) => b.type === "lyric")
      .flatMap((b) => b.chords.map((c) => c.chord));

    expect(chords).toEqual(["Hm", "G"]);
  });

  it("нормализует нераспознанную sourceKey наружу", () => {
    const result = renderChordPro("[Am]Строка", {
      fallbackKey: "g",
      targetKey: "g",
      displayMode: "letters",
    });
    expect(result.sourceKey).toBe("C");
  });

  it("применяет Nashville к уже транспонированным аккордам", () => {
    const nashville = renderChordPro(sample, {
      fallbackKey: "G",
      targetKey: "A",
      displayMode: "nashville",
    });

    const chords = nashville.blocks
      .filter((b) => b.type === "lyric")
      .flatMap((b) => b.chords.map((c) => c.chord));

    expect(chords[0]).toBe("1");
    expect(chords[1]).toBe("5");
  });
});
