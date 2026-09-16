import { describe, expect, it } from "vitest";

import { buildLineCells } from "@/features/chords/chordWords";
import { parseLyricLine } from "@/features/chords/parseChordPro";
import { insertionTargets, nextTarget, wordRangeAt } from "@/features/chords/edit/targets";

function targetsFor(raw: string) {
  const line = parseLyricLine(raw);
  return insertionTargets(buildLineCells(line.text, line.chords), line.text);
}

describe("insertionTargets", () => {
  it("даёт начала слов и конец строки", () => {
    expect(targetsFor("Бог так благ").map((t) => t.at)).toEqual([0, 4, 8, 12]);
  });

  it("не плодит дубли, когда аккорд стоит в начале слова", () => {
    expect(targetsFor("[G]Бог так").map((t) => t.at)).toEqual([0, 4, 7]);
  });

  it("аккорд внутри слова не добавляет цели: стрелками ходим по словам", () => {
    // «всегда всегда» — 13 символов, поэтому конец строки на 13.
    expect(targetsFor("все[D]гда всегда").map((t) => t.at)).toEqual([0, 7, 13]);
  });

  it("подписывает цели словами — они уходят в aria-label", () => {
    expect(targetsFor("Бог так").map((t) => t.label)).toEqual(["Бог", "так", "конец строки"]);
  });

  it("на пустой строке остаётся только конец", () => {
    expect(targetsFor("").map((t) => t.at)).toEqual([0]);
  });
});

describe("wordRangeAt", () => {
  it("находит границы слова вокруг смещения", () => {
    expect(wordRangeAt("Бог так благ", 5)).toEqual({ from: 4, to: 7 });
    expect(wordRangeAt("Бог так благ", 0)).toEqual({ from: 0, to: 3 });
    expect(wordRangeAt("Бог так благ", 12)).toEqual({ from: 8, to: 12 });
  });

  it("на пробеле отдаёт слово, закончившееся на этом смещении", () => {
    // Аккорд, стоящий на пробеле, принадлежит предыдущему слову — так его
    // и подписываем, и так сдвиг по словам ведёт себя предсказуемо.
    expect(wordRangeAt("Бог так", 3)).toEqual({ from: 0, to: 3 });
  });

  it("прижимает смещение к границам текста", () => {
    expect(wordRangeAt("Бог", 99)).toEqual({ from: 0, to: 3 });
    expect(wordRangeAt("Бог", -5)).toEqual({ from: 0, to: 3 });
  });
});

describe("nextTarget", () => {
  it("ведёт маркер к следующему слову", () => {
    const targets = targetsFor("Бог так благ");
    expect(nextTarget(targets, 0)).toBe(4);
    expect(nextTarget(targets, 4)).toBe(8);
  });

  it("на последней цели возвращает null — строка закончилась", () => {
    expect(nextTarget(targetsFor("Бог так благ"), 12)).toBeNull();
  });
});
