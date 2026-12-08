import { describe, expect, it } from "vitest";
import {
  guestTotal,
  isComplete,
  revenueTotal,
  type RevenueLike,
} from "@/server/services/calc/day-summary";

// Night reports 1–3 from quickstart V2–V4 (anonymised test data).
const nightReport1: RevenueLike[] = [
  { source: "entrance", status: "registered", amountOre: 2605000 },
  { source: "main_bar", status: "registered", amountOre: 4450700 },
  { source: "backyard", status: "registered", amountOre: 722500 },
  { source: "wardrobe", status: "missing", amountOre: null },
];
const nightReport2: RevenueLike[] = [
  { source: "entrance", status: "registered", amountOre: 2242000 },
  { source: "main_bar", status: "registered", amountOre: 4469000 },
  { source: "backyard", status: "closed", amountOre: 0 },
  { source: "wardrobe", status: "registered", amountOre: 594000 },
];
const nightReport3: RevenueLike[] = [
  { source: "entrance", status: "registered", amountOre: 2452000 },
  { source: "main_bar", status: "registered", amountOre: 5142525 },
  { source: "backyard", status: "registered", amountOre: 1148500 },
  { source: "wardrobe", status: "registered", amountOre: 582000 },
];

describe("revenueTotal", () => {
  it("V2: missing wardrobe gives 77.782,00 kr. and is provisional", () => {
    expect(revenueTotal(nightReport1)).toEqual({ totalOre: 7778200, isProvisional: true });
  });

  it("V3: a closed source counts as 0 kr. and is not provisional", () => {
    expect(revenueTotal(nightReport2)).toEqual({ totalOre: 7305000, isProvisional: false });
  });

  it("V4: keeps the øre", () => {
    expect(revenueTotal(nightReport3)).toEqual({ totalOre: 9325025, isProvisional: false });
  });

  it("is missing without revenue rows and provisional when a source is not registered", () => {
    expect(revenueTotal([])).toEqual({ totalOre: null, isProvisional: true });
    expect(revenueTotal(nightReport3.slice(0, 3))).toEqual({
      totalOre: 8743025,
      isProvisional: true,
    });
  });
});

describe("guestTotal", () => {
  it("V2: 600 + 40 + 25 + 10 = 675", () => {
    expect(guestTotal({ paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 })).toBe(
      675,
    );
  });

  it("is missing (null, never 0) if a category is missing", () => {
    expect(guestTotal({ paying: 600, guestList: null, regularPlusOne: 25, companions: 10 })).toBe(
      null,
    );
    expect(guestTotal(null)).toBeNull();
  });
});

describe("isComplete (FR-010)", () => {
  const complete = {
    revenues: nightReport1,
    guestCounts: { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 },
    cashCount: { differenceOre: 16500, floatStartOre: 58000, cashTotalOre: 80000 },
    nightReport: { moodScore: 4, narrative: "Rolig aften." },
    eventCount: 1,
  };

  it("V2 is complete: a missing source with a reason does not block closing", () => {
    expect(isComplete(complete)).toBe(true);
  });

  it("is not complete when something is missing", () => {
    expect(isComplete({ ...complete, revenues: nightReport1.slice(0, 3) })).toBe(false);
    expect(
      isComplete({ ...complete, guestCounts: { ...complete.guestCounts, companions: null } }),
    ).toBe(false);
    expect(
      isComplete({ ...complete, cashCount: { ...complete.cashCount, differenceOre: null } }),
    ).toBe(false);
    expect(isComplete({ ...complete, nightReport: { moodScore: 4, narrative: " " } })).toBe(false);
    expect(isComplete({ ...complete, nightReport: null })).toBe(false);
    expect(isComplete({ ...complete, eventCount: 0 })).toBe(false);
  });
});
