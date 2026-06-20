import { describe, expect, it } from "vitest";

import { parseChordPro, parseLyricLine } from "@/features/chords/parseChordPro";

describe("parseLyricLine", () => {
  it("разбирает инлайн-аккорды посередине слова", () => {
    const result = parseLyricLine("[G]Бог так благ, Он верен все[D]гда");
    expect(result.text).toBe("Бог так благ, Он верен всегда");
    expect(result.chords).toEqual([
      { chord: "G", at: 0 },
      { chord: "D", at: 26 },
    ]);
  });
});

describe("parseChordPro", () => {
  const sample = `{title: Бог так благ}
{key: G}

# Куплет
[G]Бог так благ
[Em]Милость Его

# Припев
[G]Бог так благ
`;

  it("извлекает директивы key и title", () => {
    const parsed = parseChordPro(sample);
    expect(parsed.keyFromContent).toBe("G");
    expect(parsed.titleFromContent).toBe("Бог так благ");
  });

  it("парсит секции и строки", () => {
    const parsed = parseChordPro(sample);
    const sections = parsed.blocks.filter((b) => b.type === "section");
    const lyrics = parsed.blocks.filter((b) => b.type === "lyric");
    expect(sections).toHaveLength(2);
    expect(sections[0]).toEqual({ type: "section", title: "Куплет" });
    expect(lyrics.length).toBeGreaterThanOrEqual(3);
  });

  it("сохраняет пустые строки", () => {
    const parsed = parseChordPro("{key: G}\n\n[G]Строка");
    expect(parsed.blocks.some((b) => b.type === "blank")).toBe(true);
  });
});
