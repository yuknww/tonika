import { describe, expect, it } from "vitest";

import {
  clampToRow,
  groupIntoRows,
  insertionSlotAt,
  parseTargetDataset,
  pickRow,
  type SlotRect,
} from "@/features/chords/edit/dragGeometry";

const rect = (left: number, top: number, width = 30, height = 20) => ({
  left,
  right: left + width,
  top,
  height,
});

describe("groupIntoRows", () => {
  it("собирает цели одного ряда и растягивает его по крайним", () => {
    const rows = groupIntoRows([rect(10, 100), rect(50, 102), rect(90, 100)]);

    expect(rows).toHaveLength(1);
    expect(rows[0]!.left).toBe(10);
    expect(rows[0]!.right).toBe(120);
  });

  it("разделяет перенесённые ряды одной строки песни", () => {
    expect(groupIntoRows([rect(10, 100), rect(10, 140)])).toHaveLength(2);
  });
});

describe("pickRow", () => {
  it("берёт ряд, ближайший по вертикали к пальцу", () => {
    const rows = groupIntoRows([rect(10, 100), rect(10, 200)]);

    expect(pickRow(rows, 105)!.top).toBe(100);
    expect(pickRow(rows, 195)!.top).toBe(200);
    expect(pickRow([], 100)).toBeNull();
  });
});

describe("clampToRow", () => {
  it("прижимает палец к краям ряда, чтобы конец строки был достижим", () => {
    const row = groupIntoRows([rect(10, 100), rect(50, 100)])[0]!;

    expect(clampToRow(row, 500)).toBe(79);
    expect(clampToRow(row, -20)).toBe(11);
    expect(clampToRow(row, 40)).toBe(40);
  });
});

describe("parseTargetDataset", () => {
  it("разбирает атрибуты цели", () => {
    expect(parseTargetDataset({ line: "4", at: "12" })).toEqual({ lineIndex: 4, at: 12 });
    expect(parseTargetDataset({ line: "0", at: "0" })).toEqual({ lineIndex: 0, at: 0 });
  });

  it("мусор и пропуски отбрасывает", () => {
    expect(parseTargetDataset(undefined)).toBeNull();
    expect(parseTargetDataset({})).toBeNull();
    expect(parseTargetDataset({ line: "abc", at: "1" })).toBeNull();
    expect(parseTargetDataset({ line: "-1", at: "1" })).toBeNull();
    expect(parseTargetDataset({ line: "1", at: "-3" })).toBeNull();
    expect(parseTargetDataset({ line: "1.5", at: "1" })).toBeNull();
  });
});

describe("insertionSlotAt", () => {
  // Ряд проигрыша: четыре чипа по 30px с зазорами.
  const chips: SlotRect[] = [
    { ...rect(10, 100), slot: 0 },
    { ...rect(50, 100), slot: 1 },
    { ...rect(90, 100), slot: 2 },
    { ...rect(130, 100), slot: 3 },
  ];

  it("левее середины чипа — перед ним", () => {
    expect(insertionSlotAt(chips, 12, 110)!.slot).toBe(0);
    expect(insertionSlotAt(chips, 52, 110)!.slot).toBe(1);
  });

  it("правее последнего чипа — в конец", () => {
    expect(insertionSlotAt(chips, 300, 110)!.slot).toBe(4);
  });

  it("маркер встаёт в зазор между чипами, а не поверх них", () => {
    const drop = insertionSlotAt(chips, 52, 110)!;
    expect(drop.caretX).toBe(45);
  });

  it("перед первым чипом маркер уходит левее его края", () => {
    expect(insertionSlotAt(chips, 12, 110)!.caretX).toBe(5);
  });

  it("на пустом ряду возвращает null", () => {
    expect(insertionSlotAt([], 10, 10)).toBeNull();
  });
});
