import { beforeEach, describe, expect, it } from "vitest";
import { expenseCategories } from "@/server/db/schema";
import {
  call,
  getDb,
  insertEvent,
  insertExpense,
  insertFixedCost,
  insertOpeningDay,
  insertRevenue,
  loginAs,
  resetDb,
  type Json,
} from "../support/api";

// SC-005 (T094): for 12 evenings with known numbers (quickstart V2–V6 in January 2026 and
// synthetic evenings in February 2026), getResult, getPeriodReport and an independent
// control calculation in this file agree to the øre.

type Source = "entrance" | "main_bar" | "backyard" | "wardrobe";
type Figure = number | "closed" | "missing";
type Evening = { date: string; revenues: Partial<Record<Source, Figure>>; expenses: [string, number][] };

const EVENINGS: Evening[] = [
  { date: "2026-01-02", revenues: {}, expenses: [["Hotel", 75000]] },
  {
    date: "2026-01-03",
    revenues: { entrance: 2242000, main_bar: 4469000, backyard: "closed", wardrobe: 594000 },
    expenses: [["DJ-honorar", 800000], ["Hotel", 75000], ["Personale", 1200000]],
  },
  {
    date: "2026-01-17",
    revenues: { entrance: 2452000, main_bar: 5142525, backyard: 1148500, wardrobe: 582000 },
    expenses: [],
  },
  {
    date: "2026-01-24",
    revenues: { entrance: 400000, main_bar: 650000, backyard: "closed", wardrobe: 70000 },
    expenses: [["Personale", 900000]],
  },
  {
    date: "2026-01-30",
    revenues: { entrance: 2605000, main_bar: 4450700, backyard: 722500, wardrobe: "missing" },
    expenses: [],
  },
  {
    date: "2026-02-06",
    revenues: { entrance: 1830050, main_bar: 3911275, backyard: 655025, wardrobe: 401500 },
    expenses: [["DJ-honorar", 650000], ["Personale", 1105050], ["Øvrige", 12599]],
  },
  {
    date: "2026-02-07",
    revenues: { entrance: 2766000, main_bar: 5233333, backyard: 1001001, wardrobe: 612000 },
    expenses: [["DJ-honorar", 1200000], ["Fly", 345678], ["Hotel", 99999], ["Personale", 1350000]],
  },
  {
    date: "2026-02-13",
    revenues: { entrance: 250000, main_bar: 480000, backyard: "closed", wardrobe: 45000 },
    expenses: [["Personale", 1100000]],
  },
  {
    date: "2026-02-14",
    revenues: { entrance: 1999999, main_bar: "missing", backyard: 777777, wardrobe: 333333 },
    expenses: [["Personale", 990000]],
  },
  {
    date: "2026-02-20",
    revenues: { entrance: 1500000, main_bar: 3600000, backyard: 900000, wardrobe: 300000 },
    expenses: [["DJ-honorar", 250000], ["DJ-honorar", 250001], ["Personale", 1000000]],
  },
  {
    date: "2026-02-21",
    revenues: { entrance: 2100000, main_bar: 4700000, backyard: "closed", wardrobe: 500000 },
    expenses: [["Personale", 1250000], ["Øvrige", 1]],
  },
  {
    date: "2026-02-27",
    revenues: { entrance: 1234567, main_bar: 2345678, backyard: 345678, wardrobe: 123456 },
    expenses: [],
  },
];

const FIXED_COSTS: [month: string, category: string, amountOre: number][] = [
  ["2026-01-01", "Husleje", 6000000],
  ["2026-02-01", "Husleje", 4500001],
  ["2026-02-01", "Forsikring", 123456],
];

// ---- The independent control calculation (data-model.md, Beregnede værdier)

type Control = {
  revenueTotalOre: number | null;
  nightExpensesOre: number;
  fixedCostShareOre: number;
  contributionOre: number | null;
  fullResultOre: number | null;
};

function controlRevenue(e: Evening): number | null {
  const figures = Object.values(e.revenues);
  if (figures.length === 0) return null;
  return figures.reduce<number>((sum, f) => sum + (typeof f === "number" ? f : 0), 0);
}

/** Each month's fixed costs over its evenings in date order; the first get 1 øre extra. */
function controlShares(): Map<string, number> {
  const shares = new Map<string, number>();
  for (const month of new Set(EVENINGS.map((e) => e.date.slice(0, 7)))) {
    const dates = EVENINGS.map((e) => e.date).filter((d) => d.startsWith(month)).sort();
    const total = FIXED_COSTS.filter(([m]) => m.startsWith(month)).reduce((sum, [, , a]) => sum + a, 0);
    const base = Math.floor(total / dates.length);
    const extra = total - base * dates.length;
    dates.forEach((date, i) => shares.set(date, base + (i < extra ? 1 : 0)));
  }
  return shares;
}

function control(e: Evening, shares: Map<string, number>): Control {
  const revenueTotalOre = controlRevenue(e);
  const nightExpensesOre = e.expenses.reduce((sum, [, amount]) => sum + amount, 0);
  const fixedCostShareOre = shares.get(e.date)!;
  const contributionOre = revenueTotalOre === null ? null : revenueTotalOre - nightExpensesOre;
  const fullResultOre = contributionOre === null ? null : contributionOre - fixedCostShareOre;
  return { revenueTotalOre, nightExpensesOre, fixedCostShareOre, contributionOre, fullResultOre };
}

// ---- Fixtures

let cookie: string;

beforeEach(async () => {
  await resetDb();
  const manager = await loginAs("manager");
  cookie = manager.cookie;
  const by = manager.user.id;

  await getDb().insert(expenseCategories).values({ name: "Forsikring", group: "fixed" });
  for (const evening of EVENINGS) {
    const day = await insertOpeningDay(evening.date, { createdBy: by });
    await insertEvent(day.id, { name: "Klubaften", type: "club_night" });
    for (const [source, figure] of Object.entries(evening.revenues) as [Source, Figure][]) {
      if (figure === "closed") await insertRevenue(day.id, source, 0, by, "closed");
      else if (figure === "missing") await insertRevenue(day.id, source, null, by);
      else await insertRevenue(day.id, source, figure, by);
    }
    for (const [categoryName, amountOre] of evening.expenses) {
      await insertExpense(day.id, { categoryName, amountOre, userId: by });
    }
  }
  for (const [month, categoryName, amountOre] of FIXED_COSTS) {
    await insertFixedCost(month, { categoryName, amountOre, userId: by });
  }
});

const get = (path: string) => call("GET", path, { cookie });
const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

describe("SC-005: 0 øre deviation between the result, the period report and the control", () => {
  it("agrees on every evening and on the period totals", async () => {
    expect(EVENINGS.length).toBeGreaterThanOrEqual(10);
    const shares = controlShares();
    const deviations: string[] = [];
    const check = (where: string, actual: unknown, expected: unknown) => {
      if (actual !== expected) deviations.push(`${where}: ${String(actual)} ≠ ${String(expected)}`);
    };

    const { body: report } = await get("/reports/period?from=2026-01-01&to=2026-02-28");
    expect(report.days.map((d: Json) => d.date)).toEqual(EVENINGS.map((e) => e.date).sort());
    const reportDays = new Map<string, Json>(report.days.map((d: Json) => [d.date, d]));

    for (const evening of EVENINGS) {
      const expected = control(evening, shares);
      const { body: result } = await get(`/opening-days/${evening.date}/result`);
      const day = reportDays.get(evening.date)!;
      const at = (field: string) => `${evening.date} ${field}`;

      check(at("result.revenueTotalOre"), result.revenueTotalOre, expected.revenueTotalOre);
      check(at("result.nightExpensesTotalOre"), result.nightExpensesTotalOre, expected.nightExpensesOre);
      check(at("result.fixedCostShareOre"), result.fixedCostShareOre, expected.fixedCostShareOre);
      check(at("result.contributionOre"), result.contributionOre, expected.contributionOre);
      check(at("result.fullResultOre"), result.fullResultOre, expected.fullResultOre);

      check(at("report.revenueTotalOre"), day.revenueTotalOre, expected.revenueTotalOre);
      check(at("report.nightExpensesOre"), day.nightExpensesOre, expected.nightExpensesOre);
      check(at("report.fixedCostShareOre"), day.fixedCostShareOre, expected.fixedCostShareOre);
      check(at("report.contributionOre"), day.contributionOre, expected.contributionOre);
      check(at("report.fullResultOre"), day.fullResultOre, expected.fullResultOre);

      // The line items of the result add up to its totals.
      const categories = result.expensesByCategory.map((c: Json) => c.amountOre);
      check(at("Σ expense categories"), sum(categories), expected.nightExpensesOre);
      if (expected.revenueTotalOre !== null) {
        check(at("Σ revenue lines"), sum(result.revenues.map((l: Json) => l.amountOre ?? 0)), expected.revenueTotalOre);
      }
      const categoryIds = result.expensesByCategory.map((c: Json) => c.category.id);
      check(at("one line per category"), new Set(categoryIds).size, categoryIds.length);
    }

    const controls = EVENINGS.map((e) => control(e, shares));
    const revenue = sum(controls.map((c) => c.revenueTotalOre ?? 0));
    const expenses = sum(controls.map((c) => c.nightExpensesOre));
    const share = sum(controls.map((c) => c.fixedCostShareOre));
    check("period revenueTotalOre", report.totals.revenueTotalOre, revenue);
    check("period nightExpensesOre", report.totals.nightExpensesOre, expenses);
    check("period fixedCostShareOre", report.totals.fixedCostShareOre, share);
    check("period contributionOre", report.totals.contributionOre, revenue - expenses);
    check("period fullResultOre", report.totals.fullResultOre, revenue - expenses - share);
    check("period openingDayCount", report.totals.openingDayCount, EVENINGS.length);

    expect(deviations).toEqual([]);
  });

  it("for a whole month the share in total is exactly the month's fixed costs", async () => {
    const january = (await get("/reports/period?from=2026-01-01&to=2026-01-31")).body;
    const february = (await get("/reports/period?from=2026-02-01&to=2026-02-28")).body;

    expect(january.totals.fixedCostShareOre).toBe(6000000);
    expect(february.totals.fixedCostShareOre).toBe(4500001 + 123456);
    expect(february.days.map((d: Json) => d.fixedCostShareOre)).toEqual([
      660494, 660494, 660494, 660494, 660494, 660494, 660493,
    ]);
  });
});
