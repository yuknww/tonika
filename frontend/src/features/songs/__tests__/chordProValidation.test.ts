import { describe, expect, it } from "vitest";

import {
  collectChordProWarnings,
  validateChordProContent,
} from "@/features/songs/chordProValidation";

describe("validateChordProContent", () => {
  it("требует непустой текст", () => {
    expect(validateChordProContent("")).toContain("Введите текст");
    expect(validateChordProContent("   \n  ")).toContain("Введите текст");
  });

  it("ловит несбалансированные скобки", () => {
    expect(validateChordProContent("[G]Строка")).toBeNull();
    expect(validateChordProContent("[GСтрока")).toContain("Незакрытая скобка");
    expect(validateChordProContent("G]Строка")).toContain("Лишняя закрывающая");
  });
});

describe("collectChordProWarnings", () => {
  it("молчит на исправном тексте", () => {
    expect(collectChordProWarnings("{key: G}\n# Куплет\n[G]Строка с [D/F#]аккордами")).toEqual([]);
  });

  it("сообщает о нераспознанной тональности в директиве", () => {
    const warnings = collectChordProWarnings("{key: Hm}\n[Am]Строка");
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.line).toBe(1);
    expect(warnings[0]?.message).toContain("Hm");
  });

  it("сообщает о нераспознанных аккордах по одному разу на токен", () => {
    const warnings = collectChordProWarnings("[Hm]Раз\n[Hm]Два\n[N.C.]Три");
    expect(warnings.map((w) => w.message)).toEqual([
      expect.stringContaining("Hm"),
      expect.stringContaining("N.C."),
    ]);
    expect(warnings[0]?.line).toBe(1);
    expect(warnings[1]?.line).toBe(3);
  });

  it("помечает строку с незакрытой скобкой как непригодную для визуальной правки", () => {
    const warnings = collectChordProWarnings("[G]Строка\nБог [D так");
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.line).toBe(2);
    expect(warnings[0]?.message).toContain("ChordPro");
  });

  it("не блокирует сохранение: у мусорного текста тоже нет ошибки валидации", () => {
    const messy = "{key: Hm}\n[Hm]Строка";
    expect(collectChordProWarnings(messy).length).toBeGreaterThan(0);
    expect(validateChordProContent(messy)).toBeNull();
  });
});
