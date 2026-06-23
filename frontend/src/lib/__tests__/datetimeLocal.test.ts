import { describe, expect, it } from "vitest";

import {
  datetimeLocalToIso,
  optionalDatetimeLocalToIso,
  toDatetimeLocalValue,
} from "@/lib/datetimeLocal";

describe("datetimeLocal", () => {
  it("конвертирует datetime-local в ISO", () => {
    const iso = datetimeLocalToIso("2026-06-24T21:00");
    expect(iso).toMatch(/2026-06-24T/);
  });

  it("возвращает null для пустой опциональной даты", () => {
    expect(optionalDatetimeLocalToIso("")).toBeNull();
    expect(optionalDatetimeLocalToIso("   ")).toBeNull();
  });

  it("форматирует Date в значение input", () => {
    const value = toDatetimeLocalValue(new Date(2026, 0, 5, 14, 30));
    expect(value).toBe("2026-01-05T14:30");
  });
});
