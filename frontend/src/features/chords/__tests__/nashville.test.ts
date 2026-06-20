import { describe, expect, it } from "vitest";

import { chordToNashville } from "@/features/chords/nashville";

describe("chordToNashville", () => {
  const key = "G";

  it("G = 1", () => {
    expect(chordToNashville("G", key)).toBe("1");
  });

  it("Am = 2m", () => {
    expect(chordToNashville("Am", key)).toBe("2m");
  });

  it("Bm = 3m", () => {
    expect(chordToNashville("Bm", key)).toBe("3m");
  });

  it("C = 4", () => {
    expect(chordToNashville("C", key)).toBe("4");
  });

  it("D = 5", () => {
    expect(chordToNashville("D", key)).toBe("5");
  });

  it("Em = 6m", () => {
    expect(chordToNashville("Em", key)).toBe("6m");
  });

  it("F#dim = 7°", () => {
    expect(chordToNashville("F#dim", key)).toBe("7°");
  });
});

describe("chordToNashville в минорной тональности Am", () => {
  it("Am = 1m", () => {
    expect(chordToNashville("Am", "Am")).toBe("1m");
  });
});
