import { describe, expect, it } from "vitest";

import { parseLyricLine } from "@/features/chords/parseChordPro";
import {
  hasLiteralOpenBracket,
  isChordOnlyLine,
  normalizeChordOnlyLine,
  serializeLyricLine,
} from "@/features/chords/edit/serializeLine";

describe("serializeLyricLine", () => {
  it("обратна parseLyricLine на типовых строках", () => {
    for (const raw of [
      "[G]Бог так благ, Он верен все[D]гда",
      "Без аккордов совсем",
      "[Em]Милость Его",
      "Аккорд на последнюю долю[Bm]",
      "[D] [A] [Bm] [G]",
    ]) {
      expect(serializeLyricLine(parseLyricLine(raw))).toBe(raw);
    }
  });

  it("ставит аккорд на нулевое смещение и за концом строки", () => {
    expect(serializeLyricLine({ text: "Бог", chords: [{ chord: "G", at: 0 }] })).toBe("[G]Бог");
    expect(serializeLyricLine({ text: "Бог", chords: [{ chord: "G", at: 3 }] })).toBe("Бог[G]");
  });

  it("прижимает смещение за пределами текста к его концу", () => {
    expect(serializeLyricLine({ text: "Бог", chords: [{ chord: "G", at: 99 }] })).toBe("Бог[G]");
    expect(serializeLyricLine({ text: "Бог", chords: [{ chord: "G", at: -5 }] })).toBe("[G]Бог");
  });

  it("сохраняет порядок двух аккордов на одном смещении", () => {
    const line = { text: "народа", chords: [{ chord: "Dm", at: 0 }, { chord: "C", at: 0 }] };
    expect(serializeLyricLine(line)).toBe("[Dm][C]народа");
    expect(parseLyricLine("[Dm][C]народа").chords.map((c) => c.chord)).toEqual(["Dm", "C"]);
  });

  it("не путается в аккордах, заданных не по возрастанию", () => {
    const line = { text: "Он благ", chords: [{ chord: "D", at: 3 }, { chord: "G", at: 0 }] };
    expect(serializeLyricLine(line)).toBe("[G]Он [D]благ");
  });

  it("round-trip не теряет литеральную закрывающую скобку", () => {
    const raw = "a[Am]]b";
    const parsed = parseLyricLine(raw);
    expect(parsed.text).toBe("a]b");
    expect(serializeLyricLine(parsed)).toBe(raw);
  });

  it("пустой текст с аккордом даёт только аккорд", () => {
    expect(serializeLyricLine({ text: "", chords: [{ chord: "G", at: 0 }] })).toBe("[G]");
  });
});

describe("normalizeChordOnlyLine", () => {
  it("приводит проигрыш к слотам 0..n-1 и n-1 пробелам", () => {
    const parsed = parseLyricLine("[C]    [F/C]  [G]");
    const normalized = normalizeChordOnlyLine(parsed.chords);

    expect(normalized.chords).toEqual([
      { chord: "C", at: 0 },
      { chord: "F/C", at: 1 },
      { chord: "G", at: 2 },
    ]);
    expect(normalized.text).toBe("  ");
    expect(serializeLyricLine(normalized)).toBe("[C] [F/C] [G]");
  });

  it("на одном аккорде даёт пустой текст", () => {
    const normalized = normalizeChordOnlyLine([{ chord: "D", at: 0 }]);
    expect(normalized.text).toBe("");
    expect(serializeLyricLine(normalized)).toBe("[D]");
  });
});

describe("isChordOnlyLine и hasLiteralOpenBracket", () => {
  it("отличает проигрыш от строки со словами", () => {
    expect(isChordOnlyLine(parseLyricLine("[D] [A]"))).toBe(true);
    expect(isChordOnlyLine(parseLyricLine("[D]Слова"))).toBe(false);
    expect(isChordOnlyLine(parseLyricLine("   "))).toBe(false);
  });

  it("ловит незакрытую скобку, оставшуюся в тексте", () => {
    expect(hasLiteralOpenBracket(parseLyricLine("Бог [D так").text)).toBe(true);
    expect(hasLiteralOpenBracket(parseLyricLine("[D]Бог так").text)).toBe(false);
    // Одиночная закрывающая безопасна: она round-trip'ится.
    expect(hasLiteralOpenBracket(parseLyricLine("a]b").text)).toBe(false);
  });
});
