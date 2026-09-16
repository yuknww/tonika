import { describe, expect, it } from "vitest";

import { buildChordWords } from "@/features/chords/chordWords";
import { parseLyricLine } from "@/features/chords/parseChordPro";

/** Собирает слова обратно в строку — текст не должен теряться при нарезке. */
function joinText(words: ReturnType<typeof buildChordWords>): string {
  return words.flat().map((cell) => cell.text).join("");
}

describe("buildChordWords", () => {
  it("не отрывает аккорд из середины слова от его слога", () => {
    const { chords, text } = parseLyricLine("[G]Бог так благ, Он верен все[D]гда");
    const words = buildChordWords(text, chords);

    expect(joinText(words)).toBe(text);

    const lastWord = words[words.length - 1];
    expect(lastWord).toEqual([
      { chord: null, text: "все" },
      { chord: "D", text: "гда" },
    ]);
  });

  it("ставит аккорд на первую ячейку слова", () => {
    const { chords, text } = parseLyricLine("[Em]Милость Его не [C]кончается");
    const words = buildChordWords(text, chords);

    expect(words[0]?.[0]).toEqual({ chord: "Em", text: "Милость " });
    expect(words[words.length - 1]?.[0]).toEqual({ chord: "C", text: "кончается" });
  });

  it("разрешает перенос только между словами", () => {
    const { chords, text } = parseLyricLine("[G]Бог так благ");
    const words = buildChordWords(text, chords);

    expect(words).toHaveLength(3);
    expect(words.map((w) => w.map((c) => c.text).join(""))).toEqual(["Бог ", "так ", "благ"]);
  });

  it("склеивает два аккорда на одной позиции, чтобы они не перекрылись", () => {
    const { chords, text } = parseLyricLine("[Dm][C]Он благ");
    const words = buildChordWords(text, chords);

    expect(words[0]?.[0]?.chord).toBe("Dm C");
  });

  it("держит аккорд за концом строки при последнем слове", () => {
    // Отдельным словом его отрывал перенос: на широком экране аккорд уезжал
    // к левому краю следующего ряда и указывал в пустоту.
    const words = buildChordWords("Он благ", [{ chord: "G", at: 7 }]);

    expect(words[words.length - 1]).toEqual([
      { chord: null, text: "благ" },
      { chord: "G", text: "" },
    ]);
    expect(joinText(words)).toBe("Он благ");
  });

  it("строка без аккордов остаётся одним потоком слов", () => {
    const words = buildChordWords("Он благ ко мне", []);

    expect(joinText(words)).toBe("Он благ ко мне");
    expect(words.every((w) => w.every((c) => c.chord === null))).toBe(true);
  });
});
