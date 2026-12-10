import { describe, expect, it } from "vitest";
import type { RevenueSourceKey } from "@/server/services/calc/day-summary";
import {
  computeDayResult,
  computePeriodTotals,
  fixedCostShare,
  type CategoryTotal,
  type DayResultInput,
  type GoalTarget,
  type RevenueRow,
} from "@/server/services/calc/result";

// T091: the result of an evening and the period totals (data-model.md, Beregnede værdier,
// Foreløbigt resultat and Periodens totaler) with the numbers from quickstart V5–V6.
// Amounts are in øre.

const JANUARY_4 = ["2026-01-02", "2026-01-03", "2026-01-17", "2026-01-30"];
const JANUARY_5 = [...JANUARY_4, "2026-01-24"];
const RENT = 6000000;

const cat = {
  dj: { id: 1, name: "DJ-honorar", group: "artist" },
  hotel: { id: 3, name: "Hotel", group: "artist" },
  staff: { id: 4, name: "Personale", group: "staff" },
} as const;

const reg = (source: RevenueSourceKey, amountOre: number): RevenueRow => ({
  source,
  status: "registered",
  amountOre,
  missingReason: null,
});
const closed = (source: RevenueSourceKey): RevenueRow => ({
  source,
  status: "closed",
  amountOre: 0,
  missingReason: null,
});
const missing = (source: RevenueSourceKey, reason: string): RevenueRow => ({
  source,
  status: "missing",
  amountOre: null,
  missingReason: reason,
});
const expense = (category: CategoryTotal["category"], amountOre: number): CategoryTotal => ({
  category,
  amountOre,
});

function day(input: Partial<DayResultInput> & Pick<DayResultInput, "date">): DayResultInput {
  return {
    status: "planned",
    revenues: [],
    guestCounts: null,
    expensesByCategory: [],
    month: { totalOre: RENT, openingDayDates: JANUARY_5 },
    ...input,
  };
}

// The five evenings of January 2026 after V6 (2026-01-24 is the loss day).
const jan02 = day({ date: "2026-01-02", expensesByCategory: [expense(cat.hotel, 75000)] });
const jan03 = day({
  date: "2026-01-03",
  revenues: [reg("entrance", 2242000), reg("main_bar", 4469000), closed("backyard"), reg("wardrobe", 594000)],
  expensesByCategory: [expense(cat.dj, 800000), expense(cat.hotel, 75000), expense(cat.staff, 1200000)],
});
const jan17 = day({
  date: "2026-01-17",
  revenues: [reg("entrance", 2452000), reg("main_bar", 5142525), reg("backyard", 1148500), reg("wardrobe", 582000)],
});
const jan24 = day({
  date: "2026-01-24",
  revenues: [reg("entrance", 400000), reg("main_bar", 650000), closed("backyard"), reg("wardrobe", 70000)],
  expensesByCategory: [expense(cat.staff, 900000)],
});
const jan30 = day({
  date: "2026-01-30",
  revenues: [
    reg("entrance", 2605000),
    reg("main_bar", 4450700),
    reg("backyard", 722500),
    missing("wardrobe", "Kassen kunne ikke printe"),
  ],
  guestCounts: { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 },
});

const noStaff = {
  code: "no_staff_expense",
  label: "Personaleudgift: ikke registreret",
  blocksClosing: false,
};

describe("computeDayResult – quickstart V5 (2026-01-03)", () => {
  const fourDays = { ...jan03, month: { totalOre: RENT, openingDayDates: JANUARY_4 } };

  it("4 opening days: 73.050,00 − 20.750,00 = 52.300,00, share 15.000,00, full result 37.300,00", () => {
    expect(computeDayResult(fourDays)).toMatchObject({
      date: "2026-01-03",
      weekday: 6,
      status: "planned",
      revenueTotalOre: 7305000,
      nightExpensesTotalOre: 2075000,
      contributionOre: 5230000,
      fixedCostShareOre: 1500000,
      fullResultOre: 3730000,
      isLoss: false,
      isProvisional: false,
      missing: [],
    });
  });

  it("a fifth opening day in the month gives share 12.000,00 and full result 40.300,00", () => {
    expect(computeDayResult(jan03)).toMatchObject({
      contributionOre: 5230000,
      fixedCostShareOre: 1200000,
      fullResultOre: 4030000,
    });
  });

  it("the line items add up exactly to the contribution and the full result", () => {
    const r = computeDayResult(fourDays);
    const revenueSum = r.revenues.reduce((sum, line) => sum + (line.amountOre ?? 0), 0);
    const expenseSum = r.expensesByCategory.reduce((sum, e) => sum + e.amountOre, 0);
    expect(revenueSum).toBe(r.revenueTotalOre);
    expect(expenseSum).toBe(r.nightExpensesTotalOre);
    expect(revenueSum - expenseSum).toBe(r.contributionOre);
    expect(revenueSum - expenseSum - (r.fixedCostShareOre ?? 0)).toBe(r.fullResultOre);
  });

  it("shows every source (a closed source as 0 kr.), every category and the bar figures", () => {
    const r = computeDayResult(fourDays);
    expect(r.revenues).toEqual([
      { source: "entrance", status: "registered", amountOre: 2242000 },
      { source: "main_bar", status: "registered", amountOre: 4469000 },
      { source: "backyard", status: "closed", amountOre: 0 },
      { source: "wardrobe", status: "registered", amountOre: 594000 },
    ]);
    expect(r.expensesByCategory).toEqual(jan03.expensesByCategory);
    expect(r.entranceOre).toBe(2242000);
    expect(r.wardrobeOre).toBe(594000);
    expect(r.bar).toEqual({
      mainBarOre: 4469000,
      backyardOre: 0,
      barSalesOre: 4469000,
      perPayingGuestOre: null,
      perGuestOre: null,
      barExpensesOre: null,
      barResultOre: null,
    });
    expect(r.goals).toEqual([]);
  });

  it("staff expense and its share of the revenue (12.000,00 / 73.050,00 = 16,4 %)", () => {
    const r = computeDayResult(fourDays);
    expect(r.staffExpensesOre).toBe(1200000);
    expect(r.staffSharePercent).toBe(16.4);
  });
});

describe("computeDayResult – loss", () => {
  it("2026-01-24: a full result below 0 is a loss (2.200,00 − 12.000,00 = −9.800,00)", () => {
    expect(computeDayResult(jan24)).toMatchObject({
      revenueTotalOre: 1120000,
      nightExpensesTotalOre: 900000,
      contributionOre: 220000,
      fixedCostShareOre: 1200000,
      fullResultOre: -980000,
      isLoss: true,
      isProvisional: false,
    });
  });

  it("without fixed costs a contribution below 0 is a loss", () => {
    const r = computeDayResult({
      ...jan24,
      expensesByCategory: [expense(cat.staff, 1500000)],
      month: { totalOre: null, openingDayDates: JANUARY_5 },
    });
    expect(r).toMatchObject({ contributionOre: -380000, fullResultOre: null, isLoss: true });
  });

  it("without fixed costs a positive contribution is not a loss", () => {
    const r = computeDayResult({ ...jan03, month: { totalOre: null, openingDayDates: JANUARY_5 } });
    expect(r).toMatchObject({ contributionOre: 5230000, fullResultOre: null, isLoss: false });
  });
});

describe("computeDayResult – missing figures", () => {
  it("an evening without revenues shows 'mangler' everywhere, never 0 (2026-01-02)", () => {
    const r = computeDayResult(jan02);
    expect(r).toMatchObject({
      revenueTotalOre: null,
      entranceOre: null,
      wardrobeOre: null,
      nightExpensesTotalOre: 75000,
      contributionOre: null,
      fixedCostShareOre: 1200000,
      fullResultOre: null,
      isLoss: false,
      isProvisional: true,
      payingGuests: null,
      totalGuests: null,
    });
    expect(r.revenues.every((line) => line.status === "not_registered" && line.amountOre === null)).toBe(true);
    expect(r.bar).toMatchObject({ mainBarOre: null, backyardOre: null, barSalesOre: null, perGuestOre: null });
    expect(r.staffSharePercent).toBeNull();
    expect(r.missing).toEqual([
      { code: "revenue_not_registered", label: "Entré: ikke registreret", source: "entrance", blocksClosing: true },
      { code: "revenue_not_registered", label: "Indebar: ikke registreret", source: "main_bar", blocksClosing: true },
      { code: "revenue_not_registered", label: "Udebar: ikke registreret", source: "backyard", blocksClosing: true },
      { code: "revenue_not_registered", label: "Garderobe: ikke registreret", source: "wardrobe", blocksClosing: true },
      noStaff,
    ]);
  });

  it("a source registered as missing makes the result provisional and names the reason (2026-01-30)", () => {
    const r = computeDayResult(jan30);
    expect(r.revenueTotalOre).toBe(7778200);
    expect(r.isProvisional).toBe(true);
    expect(r.revenues[3]).toEqual({ source: "wardrobe", status: "missing", amountOre: null });
    expect(r.missing).toEqual([
      {
        code: "revenue_missing",
        label: "Garderobe: mangler (kassen kunne ikke printe)",
        source: "wardrobe",
        blocksClosing: false,
      },
      noStaff,
    ]);
  });

  it("no staff expense makes the result provisional (2026-01-17)", () => {
    const r = computeDayResult(jan17);
    expect(r).toMatchObject({ revenueTotalOre: 9325025, contributionOre: 9325025, isProvisional: true });
    expect(r.missing).toEqual([noStaff]);
  });

  it("missing fixed costs only affect the full result", () => {
    const r = computeDayResult({ ...jan03, month: { totalOre: null, openingDayDates: JANUARY_5 } });
    expect(r).toMatchObject({
      isProvisional: false,
      contributionOre: 5230000,
      fixedCostShareOre: null,
      fullResultOre: null,
    });
    expect(r.missing).toEqual([
      {
        code: "fixed_costs_not_registered",
        label: "Faste udgifter for januar 2026: ikke registreret",
        blocksClosing: false,
      },
    ]);
  });

  it("a missing bar source makes bar sales 'mangler' (not 0 kr.)", () => {
    const r = computeDayResult({
      ...jan03,
      revenues: [reg("entrance", 2242000), missing("main_bar", "Ikke talt op"), closed("backyard"), reg("wardrobe", 594000)],
    });
    expect(r.bar).toMatchObject({ mainBarOre: null, backyardOre: 0, barSalesOre: null });
    expect(r.revenueTotalOre).toBe(2836000);
    expect(r.isProvisional).toBe(true);
  });
});

describe("computeDayResult – bar sales per guest (quickstart V6)", () => {
  it("2026-01-30: 51.732,00 kr., 86,22 per paying guest and 76,64 per guest", () => {
    const r = computeDayResult(jan30);
    expect(r.payingGuests).toBe(600);
    expect(r.totalGuests).toBe(675);
    expect(r.bar).toMatchObject({
      mainBarOre: 4450700,
      backyardOre: 722500,
      barSalesOre: 5173200,
      perPayingGuestOre: 8622,
      perGuestOre: 7664,
    });
  });

  it("2026-01-17 without guest counts: bar sales per guest is 'mangler'", () => {
    const r = computeDayResult(jan17);
    expect(r.totalGuests).toBeNull();
    expect(r.bar).toMatchObject({ barSalesOre: 6291025, perPayingGuestOre: null, perGuestOre: null });
  });

  it("0 guests: bar sales per guest is 'mangler'", () => {
    const r = computeDayResult({
      ...jan17,
      guestCounts: { paying: 0, guestList: 0, regularPlusOne: 0, companions: 0 },
    });
    expect(r.totalGuests).toBe(0);
    expect(r.bar).toMatchObject({ perPayingGuestOre: null, perGuestOre: null });
  });
});

describe("computeDayResult – the bar's result (T142, FR-034, quickstart V11 step 1)", () => {
  const purchase = { id: 7, name: "Varekøb bar", group: "bar" } as const;
  const draughtBeer = { id: 8, name: "Fadøl", group: "bar" } as const;

  it("is bar sales − the expenses in the group bar: 62.910,25 − 15.000,00 = 47.910,25 (2026-01-17)", () => {
    const r = computeDayResult({ ...jan17, expensesByCategory: [expense(purchase, 1500000)] });
    expect(r.bar).toMatchObject({ barSalesOre: 6291025, barExpensesOre: 1500000, barResultOre: 4791025 });
  });

  it("is missing without bar expenses, whatever the other groups cost (2026-01-03)", () => {
    expect(computeDayResult(jan03).bar).toMatchObject({ barExpensesOre: null, barResultOre: null });
  });

  it("adds up every bar category and nothing else, and may be negative", () => {
    const r = computeDayResult({
      ...jan24,
      expensesByCategory: [expense(cat.staff, 900000), expense(purchase, 600000), expense(draughtBeer, 400000)],
    });
    expect(r.bar).toMatchObject({ barSalesOre: 650000, barExpensesOre: 1000000, barResultOre: -350000 });
  });

  it("a bar expense of 0 kr. is a registered bar expense", () => {
    const r = computeDayResult({ ...jan17, expensesByCategory: [expense(purchase, 0)] });
    expect(r.bar).toMatchObject({ barExpensesOre: 0, barResultOre: 6291025 });
  });

  it("is missing when the bar sales are missing, but the bar expenses are kept", () => {
    const r = computeDayResult({ ...jan02, expensesByCategory: [expense(purchase, 100000)] });
    expect(r.bar).toMatchObject({ barSalesOre: null, barExpensesOre: 100000, barResultOre: null });
  });
});

describe("computeDayResult – goals (T141, FR-032, quickstart V11 step 3)", () => {
  const saturday = (metric: GoalTarget["metric"], target: number): GoalTarget => ({ weekday: 6, metric, target });
  const friday = (metric: GoalTarget["metric"], target: number): GoalTarget => ({ weekday: 5, metric, target });
  const jan03WithGuests = { ...jan03, guestCounts: { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 } };

  it("520 paying guests are below the goal 550", () => {
    expect(computeDayResult({ ...jan03WithGuests, goals: [saturday("paying_guests", 550)] }).goals).toEqual([
      { metric: "paying_guests", target: 550, actual: 520, isBelow: true },
    ]);
  });

  it("uses only the goals of the day's weekday, in the order paying guests, contribution, full result", () => {
    const goals = [saturday("full_result", 0), friday("paying_guests", 700), saturday("contribution", 6000000)];
    expect(computeDayResult({ ...jan24, goals }).goals).toEqual([
      { metric: "contribution", target: 6000000, actual: 220000, isBelow: true },
      { metric: "full_result", target: 0, actual: -980000, isBelow: true },
    ]);
    expect(computeDayResult({ ...jan30, goals }).goals).toEqual([
      { metric: "paying_guests", target: 700, actual: 600, isBelow: true },
    ]);
  });

  it("a goal that is met exactly is not below", () => {
    const goals = [saturday("paying_guests", 520), saturday("contribution", 5230000)];
    expect(computeDayResult({ ...jan03WithGuests, goals }).goals).toEqual([
      { metric: "paying_guests", target: 520, actual: 520, isBelow: false },
      { metric: "contribution", target: 5230000, actual: 5230000, isBelow: false },
    ]);
  });

  it("a missing figure is never below its goal", () => {
    expect(computeDayResult({ ...jan17, goals: [saturday("paying_guests", 550)] }).goals).toEqual([
      { metric: "paying_guests", target: 550, actual: null, isBelow: false },
    ]);
    const withoutRent = { ...jan03, month: { totalOre: null, openingDayDates: JANUARY_5 } };
    expect(computeDayResult({ ...withoutRent, goals: [saturday("full_result", 0)] }).goals).toEqual([
      { metric: "full_result", target: 0, actual: null, isBelow: false },
    ]);
  });

  it("without goals nothing is compared", () => {
    expect(computeDayResult({ ...jan03WithGuests, goals: [] }).goals).toEqual([]);
    expect(computeDayResult(jan03WithGuests).goals).toEqual([]);
  });
});

describe("fixedCostShare", () => {
  it("splits 100,00 kr. on three days as 33,34 + 33,33 + 33,33 in date order", () => {
    const month = { totalOre: 10000, openingDayDates: ["2026-02-20", "2026-02-06", "2026-02-13"] };
    expect(fixedCostShare("2026-02-06", month)).toBe(3334);
    expect(fixedCostShare("2026-02-13", month)).toBe(3333);
    expect(fixedCostShare("2026-02-20", month)).toBe(3333);
  });

  it("the shares add up exactly to the month's fixed costs", () => {
    const month = { totalOre: 6000001, openingDayDates: JANUARY_5 };
    const sum = JANUARY_5.reduce((total, date) => total + (fixedCostShare(date, month) ?? 0), 0);
    expect(sum).toBe(6000001);
  });

  it("is null when the month has no fixed costs", () => {
    expect(fixedCostShare("2026-01-03", { totalOre: null, openingDayDates: JANUARY_5 })).toBeNull();
  });
});

describe("computePeriodTotals – quickstart V6 (January 2026)", () => {
  const days = [jan02, jan03, jan17, jan24, jan30];

  it("sums the available values: contribution 224.782,25 and full result 164.782,25", () => {
    expect(computePeriodTotals(days.map(computeDayResult))).toEqual({
      openingDayCount: 5,
      provisionalDayCount: 3,
      lossDayCount: 1,
      entranceOre: 7699000,
      barOre: 16583225,
      wardrobeOre: 1246000,
      revenueTotalOre: 25528225,
      nightExpensesOre: 3050000,
      fixedCostShareOre: 6000000,
      contributionOre: 22478225,
      fullResultOre: 16478225,
      payingGuests: 600,
      totalGuests: 675,
      barPerPayingGuestOre: 8622,
      barPerGuestOre: 7664,
    });
  });

  it("the full result is 'mangler' when a day misses fixed costs", () => {
    const withoutRent = days.map((d) => computeDayResult({ ...d, month: { totalOre: null, openingDayDates: JANUARY_5 } }));
    expect(computePeriodTotals(withoutRent)).toMatchObject({
      contributionOre: 22478225,
      fixedCostShareOre: 0,
      fullResultOre: null,
    });
  });

  it("an empty period gives 0 and no ratios", () => {
    expect(computePeriodTotals([])).toMatchObject({
      openingDayCount: 0,
      revenueTotalOre: 0,
      contributionOre: 0,
      fullResultOre: 0,
      barPerPayingGuestOre: null,
      barPerGuestOre: null,
    });
  });
});
