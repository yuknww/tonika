import { describe, expect, it } from "vitest";

import { parseLyricLine } from "@/features/chords/parseChordPro";
import { lineCount, readLine } from "@/features/chords/edit/lines";
import {
  caretTextAt,
  remapChordOffsets,
  setLineText,
  setSectionTitle,
} from "@/features/chords/edit/textEdit";

const SONG = [
  "{key: D}",
  "# Куплет",
  "Мы [G]входим в [D]Божии врата",
  "",
  "[D] [A] [Bm] [G]",
].join("\n");

const DIRECTIVE = 0;
const SECTION = 1;
const LYRIC = 2;
const BLANK = 3;
const INTRO = 4;

/** Все строки, кроме указанной, должны остаться байт-в-байт. */
function untouched(before: string, after: string, changed: number): boolean {
  for (let i = 0; i < lineCount(before); i += 1) {
    if (i !== changed && readLine(before, i) !== readLine(after, i)) return false;
  }
  return true;
}

/** Аккорды строки после правки — в виде `Имя@смещение`. */
function chordsOf(content: string, lineIndex: number): string[] {
  const parsed = parseLyricLine(readLine(content, lineIndex) ?? "");
  return parsed.chords.map((chord) => `${chord.chord}@${chord.at}`);
}

describe("remapChordOffsets", () => {
  it("не двигает ничего, когда текст не менялся", () => {
    const chords = [{ chord: "G", at: 3 }, { chord: "D", at: 12 }];
    expect(remapChordOffsets("Мы входим в Божии", "Мы входим в Божии", chords)).toEqual(chords);
  });

  it("оставляет аккорды на месте при точечной опечатке", () => {
    const result = remapChordOffsets("Божии врата", "Божьи врата", [
      { chord: "D", at: 0 },
      { chord: "G", at: 6 },
    ]);
    expect(result).toEqual([{ chord: "D", at: 0 }, { chord: "G", at: 6 }]);
  });

  it("уводит хвостовой аккорд вместе с концом строки", () => {
    expect(remapChordOffsets("Бог", "Богу", [{ chord: "G", at: 0 }, { chord: "D", at: 3 }])).toEqual(
      [{ chord: "G", at: 0 }, { chord: "D", at: 4 }],
    );
  });

  it("ведёт аккорд за его буквами при дописывании в начало", () => {
    expect(remapChordOffsets("всегда", "навсегда", [{ chord: "D", at: 3 }])).toEqual([
      { chord: "D", at: 5 },
    ]);
  });

  it("прижимает аккорд к началу слова, если его буквы стёрты", () => {
    expect(remapChordOffsets("Мы входим", "Мы идём", [{ chord: "D", at: 6 }])).toEqual([
      { chord: "D", at: 3 },
    ]);
  });

  it("оставляет массив упорядоченным по смещению", () => {
    const result = remapChordOffsets("абвгде", "аХе", [
      { chord: "G", at: 1 },
      { chord: "D", at: 3 },
    ]);
    expect(result.map((chord) => chord.at)).toEqual([0, 1]);
    expect(result).toEqual([{ chord: "D", at: 0 }, { chord: "G", at: 1 }]);
  });
});

describe("setLineText", () => {
  it("правит слова и не трогает остальные строки", () => {
    const result = setLineText(SONG, LYRIC, "Мы входим в Божьи врата");
    expect(result.rejected).toBeNull();
    expect(untouched(SONG, result.content, LYRIC)).toBe(true);
    expect(lineCount(result.content)).toBe(lineCount(SONG));
    expect(readLine(result.content, LYRIC)).toBe("Мы [G]входим в [D]Божьи врата");
  });

  it("переносит аккорды при вставке слова в начало строки", () => {
    const result = setLineText(SONG, LYRIC, "И мы входим в Божии врата");
    expect(chordsOf(result.content, LYRIC)).toEqual(["G@5", "D@14"]);
  });

  it("сохраняет CRLF в остальных строках", () => {
    const crlf = SONG.replace(/\n/g, "\r\n");
    const result = setLineText(crlf, LYRIC, "Мы входим в Божьи врата");
    expect(result.content.split("\r\n")).toHaveLength(5);
    // Ни одного одиночного перевода строки: файл не переписан в LF.
    expect(/[^\r]\n/.test(result.content)).toBe(false);
  });

  it("отказывается писать скобку в текст", () => {
    const result = setLineText(SONG, LYRIC, "Мы [G]входим");
    expect(result.rejected).toBe("text-has-bracket");
    expect(result.content).toBe(SONG);
  });

  it("отказывается вставлять несколько строк в одну", () => {
    const result = setLineText(SONG, LYRIC, "Первая\nВторая");
    expect(result.rejected).toBe("text-multiline");
    expect(result.content).toBe(SONG);
  });

  it("отказывается превращать строку в секцию или директиву", () => {
    expect(setLineText(SONG, LYRIC, "# Припев").rejected).toBe("text-is-directive");
    expect(setLineText(SONG, LYRIC, "{key: G}").rejected).toBe("text-is-directive");
    expect(setLineText(SONG, LYRIC, "   # Припев").rejected).toBe("text-is-directive");
    expect(setLineText(SONG, LYRIC, "# Припев").content).toBe(SONG);
  });

  it("не правит проигрыш и директиву", () => {
    expect(setLineText(SONG, INTRO, "Слова").rejected).toBe("not-editable-text");
    expect(setLineText(SONG, DIRECTIVE, "Слова").rejected).toBe("not-editable-text");
    expect(setLineText(SONG, 99, "Слова").rejected).toBe("line-not-found");
  });

  it("чинит строку с незакрытой скобкой — это и есть выход из тупика", () => {
    const broken = "Бог [D так";
    const result = setLineText(broken, 0, "Бог так");
    expect(result.rejected).toBeNull();
    expect(result.content).toBe("Бог так");
  });

  it("ставит маркер в начало правленого слова", () => {
    expect(setLineText(SONG, LYRIC, "Мы входим в Божьи врата").caretAt).toBe(12);
  });
});

describe("setSectionTitle", () => {
  it("переименовывает секцию", () => {
    const result = setSectionTitle(SONG, SECTION, "Припев");
    expect(result.rejected).toBeNull();
    expect(readLine(result.content, SECTION)).toBe("# Припев");
    expect(untouched(SONG, result.content, SECTION)).toBe(true);
  });

  it("не удваивает решётку, если её набрали руками", () => {
    expect(readLine(setSectionTitle(SONG, SECTION, "# Припев").content, SECTION)).toBe("# Припев");
  });

  it("отвергает пустое название и не-секцию", () => {
    expect(setSectionTitle(SONG, SECTION, "   ").rejected).toBe("empty-title");
    expect(setSectionTitle(SONG, LYRIC, "Припев").rejected).toBe("not-a-section");
  });
});

describe("caretTextAt", () => {
  it("отдаёт слова строки и название секции", () => {
    expect(caretTextAt(SONG, LYRIC)).toEqual({ kind: "lyric", text: "Мы входим в Божии врата" });
    expect(caretTextAt(SONG, SECTION)).toEqual({ kind: "section", text: "Куплет" });
  });

  it("пустая строка правится: с неё начинается новая строка песни", () => {
    expect(caretTextAt(SONG, BLANK)).toEqual({ kind: "lyric", text: "" });
  });

  it("молчит там, где печатать нечего", () => {
    // В проигрыше `at` — номер слота, а не смещение в тексте: каретке там не место.
    expect(caretTextAt(SONG, DIRECTIVE)).toBeNull();
    expect(caretTextAt(SONG, INTRO)).toBeNull();
    expect(caretTextAt(SONG, 99)).toBeNull();
  });
});

describe("посимвольный набор", () => {
  it("первая буква превращает пустую строку в строку песни", () => {
    const step = setLineText(SONG, BLANK, "М");

    expect(step.rejected).toBeNull();
    expect(readLine(step.content, BLANK)).toBe("М");
    expect(untouched(SONG, step.content, BLANK)).toBe(true);
  });

  it("строку с аккордами не дать стереть до конца", () => {
    // Иначе она превратилась бы в проигрыш: он рисуется рядом чипов без поля ввода,
    // и человек остался бы без каретки и без клавиатуры посреди набора.
    const step = setLineText(SONG, LYRIC, "");

    expect(step.rejected).toBe("line-keeps-chords");
    expect(step.content).toBe(SONG);
  });

  it("строку без аккордов стереть можно — она станет пустой", () => {
    const plain = "Мы входим в Божии врата";
    const step = setLineText(plain, 0, "");

    expect(step.rejected).toBeNull();
    expect(step.content).toBe("");
  });

  it("строка без слов остаётся проигрышем и текстом не правится", () => {
    expect(setLineText(SONG, INTRO, "Мы входим").rejected).toBe("not-editable-text");
    expect(setLineText(SONG, DIRECTIVE, "Мы входим").rejected).toBe("not-editable-text");
  });

  it("набранная скобка отвергается, а текст остаётся прежним", () => {
    const step = setLineText(SONG, LYRIC, "Мы [входим");

    expect(step.rejected).toBe("text-has-bracket");
    expect(step.content).toBe(SONG);
  });
});
