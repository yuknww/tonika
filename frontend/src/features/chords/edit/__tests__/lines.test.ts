import { describe, expect, it } from "vitest";

import {
  getLineRange,
  insertAfterIndex,
  insertLine,
  lineCount,
  readLine,
  removeLine,
  replaceLine,
} from "@/features/chords/edit/lines";

describe("lineCount", () => {
  it("совпадает с разбивкой, которую делает parseChordPro", () => {
    for (const content of ["", "a", "a\nb", "a\n", "a\r\nb", "a\r\nb\r\n"]) {
      expect(lineCount(content)).toBe(content.split(/\r?\n/).length);
    }
  });
});

describe("readLine и getLineRange", () => {
  it("отдают строку без символов перевода строки, включая CRLF", () => {
    const content = "{key: G}\r\n# Куплет\r\n[G]Строка";
    expect(readLine(content, 0)).toBe("{key: G}");
    expect(readLine(content, 1)).toBe("# Куплет");
    expect(readLine(content, 2)).toBe("[G]Строка");
  });

  it("возвращают null вне диапазона", () => {
    expect(readLine("a\nb", 2)).toBeNull();
    expect(readLine("a\nb", -1)).toBeNull();
    expect(getLineRange("a\nb", 5)).toBeNull();
  });

  it("видит пустую последнюю строку после финального перевода строки", () => {
    expect(readLine("a\n", 1)).toBe("");
  });
});

describe("replaceLine", () => {
  it("не меняет ни один байт вне правимой строки", () => {
    const content = "{key: G}\r\n\r\n# Куплет\r\n[G]Первая\r\nВторая  ";
    const next = replaceLine(content, 3, "[A]Первая");

    expect(next).toBe("{key: G}\r\n\r\n# Куплет\r\n[A]Первая\r\nВторая  ");
    // CRLF сохранён, хвостовые пробелы последней строки целы.
    expect(next.split("\r\n")).toHaveLength(5);
    expect(next.endsWith("Вторая  ")).toBe(true);
  });

  it("правит первую и последнюю строку, не ломая соседей", () => {
    expect(replaceLine("a\nb\nc", 0, "X")).toBe("X\nb\nc");
    expect(replaceLine("a\nb\nc", 2, "X")).toBe("a\nb\nX");
  });

  it("работает на единственной строке и не трогает текст вне диапазона", () => {
    expect(replaceLine("one", 0, "two")).toBe("two");
    expect(replaceLine("a\nb", 7, "X")).toBe("a\nb");
  });

  it("не меняет число строк — от этого зависит межстрочное перемещение", () => {
    const content = "a\nb\nc";
    expect(lineCount(replaceLine(content, 1, ""))).toBe(lineCount(content));
  });
});

describe("insertLine и removeLine", () => {
  it("вставляет перед указанной строкой и в конец", () => {
    expect(insertLine("a\nc", 1, "b")).toBe("a\nb\nc");
    expect(insertLine("a\nb", 9, "c")).toBe("a\nb\nc");
  });

  it("сохраняет CRLF при вставке", () => {
    expect(insertLine("a\r\nc", 1, "b")).toBe("a\r\nb\r\nc");
  });

  it("в пустой текст кладёт строку без ведущего перевода строки", () => {
    // `lineCount("")` равен единице, хотя содержимого нет: без поправки каждая
    // собранная с нуля песня начиналась бы с пустой строки.
    expect(insertLine("", 0, "[C]")).toBe("[C]");
    expect(insertLine("", 5, "[C]")).toBe("[C]");
    expect(insertAfterIndex("", 0)).toBe(0);
    expect(insertAfterIndex("a\nb", 0)).toBe(1);
    expect(insertAfterIndex("a\nb", 9)).toBe(2);
  });

  it("удаляет строку вместе с её переводом строки", () => {
    expect(removeLine("a\nb\nc", 1)).toBe("a\nc");
    expect(removeLine("a\nb\nc", 0)).toBe("b\nc");
    expect(removeLine("a\nb\nc", 2)).toBe("a\nb");
    expect(removeLine("one", 0)).toBe("");
  });
});
