import { describe, expect, it } from "vitest";

import { insertPart, serializeSectionLine } from "@/features/chords/edit/insertParts";
import { lineCount, readLine } from "@/features/chords/edit/lines";

const SONG = ["# Куплет", "Мы входим в Божии врата", "Для народа Своего"].join("\n");

describe("serializeSectionLine", () => {
  it("собирает строку секции и убирает решётку, набранную человеком", () => {
    expect(serializeSectionLine("Припев")).toBe("# Припев");
    expect(serializeSectionLine("# Припев")).toBe("# Припев");
    expect(serializeSectionLine("  Припев 2  ")).toBe("# Припев 2");
  });

  it("на пустом названии отказывает", () => {
    // Строка `#` перестала бы быть секцией и молча стала бы словами песни.
    expect(serializeSectionLine("")).toBeNull();
    expect(serializeSectionLine("  ")).toBeNull();
    expect(serializeSectionLine("##")).toBeNull();
  });

  it("перевод строки внутри названия не ломает построчность", () => {
    expect(serializeSectionLine("Припев\nвторой")).toBe("# Припев второй");
  });
});

describe("insertPart", () => {
  it("вставляет секцию после указанной строки и отдаёт её индекс", () => {
    const result = insertPart(SONG, 1, "section", "Припев");

    expect(result).not.toBeNull();
    expect(result?.lineIndex).toBe(2);
    expect(readLine(result?.content ?? "", 2)).toBe("# Припев");
    expect(readLine(result?.content ?? "", 3)).toBe("Для народа Своего");
  });

  it("вставляет пустую строку и строку слов — это одна и та же пустая строка", () => {
    const lyric = insertPart(SONG, 0, "lyric");
    const blank = insertPart(SONG, 0, "blank");

    expect(lyric?.content).toBe(blank?.content);
    expect(readLine(lyric?.content ?? "", 1)).toBe("");
    expect(lineCount(lyric?.content ?? "")).toBe(lineCount(SONG) + 1);
  });

  it("после последней строки дописывает в конец", () => {
    const result = insertPart(SONG, 2, "section", "Бридж");

    expect(result?.lineIndex).toBe(3);
    expect(result?.content).toBe(`${SONG}\n# Бридж`);
  });

  it("в пустую песню вставляет нулевой строкой, без ведущего перевода строки", () => {
    // Раньше `lineCount("")` равнялся единице, и первая же вставка давала `"\n# Куплет"`:
    // каждая собранная с нуля песня начиналась с пустой строки.
    const result = insertPart("", 0, "section", "Куплет");

    expect(result?.lineIndex).toBe(0);
    expect(result?.content).toBe("# Куплет");
  });

  it("сохраняет CRLF текста", () => {
    const crlf = "# Куплет\r\nМы входим";
    const result = insertPart(crlf, 1, "section", "Припев");

    expect(result?.content).toBe("# Куплет\r\nМы входим\r\n# Припев");
  });

  it("на пустом названии секции ничего не вставляет", () => {
    expect(insertPart(SONG, 1, "section", "   ")).toBeNull();
  });
});
