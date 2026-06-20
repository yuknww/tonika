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
