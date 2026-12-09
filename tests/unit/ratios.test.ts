import { describe, expect, it } from "vitest";
import {
  averageOneDecimal,
  averageOre,
  barSales,
  divideRoundHalfUp,
  percentShare,
  perGuest,
  shareThreeDecimals,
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

  it("shareThreeDecimals gives the share with three decimals, missing without a whole or with 0", () => {
    // Staff expense 9.000,00 of a revenue of 11.200,00 = 0,80357… (US-12, FR-029)
    expect(shareThreeDecimals(900000, 1120000)).toBe(0.804);
    expect(shareThreeDecimals(1000000, 7778200)).toBe(0.129);
    expect(shareThreeDecimals(0, 9325025)).toBe(0);
    expect(shareThreeDecimals(30000, 0)).toBeNull();
    expect(shareThreeDecimals(50000, null)).toBeNull();
  });

  it("averages only the values that exist, rounded half up", () => {
    expect(averageOneDecimal([451, 120])).toBe(285.5);
    expect(averageOneDecimal([1, 1, 2])).toBe(1.3);
    expect(averageOneDecimal([583, null])).toBe(583);
    expect(averageOneDecimal([null, null])).toBeNull();
    expect(averageOneDecimal([])).toBeNull();

    // (87.430,25 + 10.500,00) / 2 = 48.965,125 kr. → 48.965,13 kr.
    expect(averageOre([8743025, 1050000])).toBe(4896513);
    expect(averageOre([null, 6721000])).toBe(6721000);
    expect(averageOre([null])).toBeNull();
  });
});
