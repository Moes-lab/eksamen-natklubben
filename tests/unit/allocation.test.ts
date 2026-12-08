import { describe, expect, it } from "vitest";
import { splitEvenly } from "@/server/services/calc/allocation";

describe("splitEvenly (FR-037, Å-08)", () => {
  it("10000 on 3 = 3334 + 3333 + 3333", () => {
    expect(splitEvenly(10000, 3)).toEqual([3334, 3333, 3333]);
  });

  it("hotel 1.500,01 kr. on 2 evenings = 750,01 + 750,00", () => {
    expect(splitEvenly(150001, 2)).toEqual([75001, 75000]);
  });

  it("the parts always sum to exactly T", () => {
    for (const total of [0, 1, 7, 99, 100, 123457, 2_000_000_01]) {
      for (const n of [1, 2, 3, 4, 7, 13, 31]) {
        const parts = splitEvenly(total, n);
        expect(parts).toHaveLength(n);
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("rejects invalid input", () => {
    expect(() => splitEvenly(100, 0)).toThrow(RangeError);
    expect(() => splitEvenly(-1, 2)).toThrow(RangeError);
    expect(() => splitEvenly(1.5, 2)).toThrow(RangeError);
  });
});
