import { describe, expect, it } from "vitest";
import {
  barSales,
  divideRoundHalfUp,
  percentShare,
  perGuest,
} from "@/server/services/calc/ratios";

describe("ratios (data-model.md, Beregnede værdier)", () => {
  it("bar sales per paying guest and per guest, rounded half up", () => {
    const bar = barSales(4450700, 722500);
    expect(bar).toBe(5173200);
    expect(perGuest(bar, 600)).toBe(8622);
    expect(perGuest(bar, 675)).toBe(7664);
  });

  it("rounds half up", () => {
    expect(divideRoundHalfUp(5, 2)).toBe(3);
    expect(divideRoundHalfUp(7, 2)).toBe(4);
    expect(divideRoundHalfUp(4, 3)).toBe(1);
    expect(divideRoundHalfUp(-5, 2)).toBe(-2);
  });

  it("is missing when an input is missing or the denominator is 0", () => {
    expect(perGuest(null, 600)).toBeNull();
    expect(perGuest(5173200, null)).toBeNull();
    expect(perGuest(5173200, 0)).toBeNull();
    expect(barSales(4450700, null)).toBeNull();
    expect(percentShare(100, 0)).toBeNull();
  });

  it("percentShare gives one decimal", () => {
    expect(percentShare(1, 3)).toBe(33.3);
    expect(percentShare(2, 3)).toBe(66.7);
    expect(percentShare(50000, 7778200)).toBe(0.6);
  });
});
