import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { expenseCategories } from "@/server/db/schema";
import {
  call,
  getDb,
  insertExpense,
  insertGuestCounts,
  insertOpeningDay,
  insertRevenue,
  loginAs,
  resetDb,
  type ApiResponse,
  type Json,
} from "../support/api";

// US8 (T137): the bar's result = bar sales − the expenses in the group `bar` (US-13, FR-034,
// data-model.md, Beregnede værdier; quickstart V11 step 1). Without bar expenses it is
// missing – never shown as if the bar sales were the result.

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let dayIds: Record<string, number>;

/** The January evenings from quickstart V5–V6 that matter for the bar. */
async function seedJanuary() {
  const by = manager.user.id;

  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by });

  const d03 = await insertOpeningDay("2026-01-03", { createdBy: by });
  await insertRevenue(d03.id, "entrance", 2242000, by);
  await insertRevenue(d03.id, "main_bar", 4469000, by);
  await insertRevenue(d03.id, "backyard", 0, by, "closed");
  await insertRevenue(d03.id, "wardrobe", 594000, by);
  await insertGuestCounts(d03.id, { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 }, by);
  await insertExpense(d03.id, { categoryName: "DJ-honorar", amountOre: 800000, userId: by });
  await insertExpense(d03.id, { categoryName: "Hotel", amountOre: 75000, userId: by });
  await insertExpense(d03.id, { categoryName: "Personale", amountOre: 1200000, userId: by });

  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by });
  await insertRevenue(d17.id, "entrance", 2452000, by);
  await insertRevenue(d17.id, "main_bar", 5142525, by);
  await insertRevenue(d17.id, "backyard", 1148500, by);
  await insertRevenue(d17.id, "wardrobe", 582000, by);

  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by });
  await insertRevenue(d24.id, "entrance", 400000, by);
  await insertRevenue(d24.id, "main_bar", 650000, by);
  await insertRevenue(d24.id, "backyard", 0, by, "closed");
  await insertRevenue(d24.id, "wardrobe", 70000, by);
  await insertExpense(d24.id, { categoryName: "Personale", amountOre: 900000, userId: by });

  dayIds = { "2026-01-02": d02.id, "2026-01-03": d03.id, "2026-01-17": d17.id, "2026-01-24": d24.id };
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  await seedJanuary();
});

/** Checks the status and returns the body. */
async function ok(response: Promise<ApiResponse>, status = 200): Promise<Json> {
  const res = await response;
  expect(res.status, `${status} expected: ${JSON.stringify(res.body)}`).toBe(status);
  return res.body;
}

const send = (method: string, path: string, body?: unknown) => call(method, path, { cookie: manager.cookie, body });
const barOf = async (date: string) => (await ok(send("GET", `/opening-days/${date}/result`))).bar;

/** A category in the group `bar`, straight into the database. */
async function barCategory(name: string): Promise<void> {
  await getDb().insert(expenseCategories).values({ name, group: "bar" });
}

const expense = (date: string, categoryName: string, amountOre: number) =>
  insertExpense(dayIds[date], { categoryName, amountOre, userId: manager.user.id });

describe("the bar's result (FR-034, quickstart V11 step 1)", () => {
  it("is 47.910,25 for 2026-01-17 with 15.000,00 in the group bar", async () => {
    const category = await ok(send("POST", "/expense-categories", { name: "Varekøb bar", group: "bar" }), 201);
    await ok(send("POST", "/expenses", { categoryId: category.id, amountOre: 1500000, dates: ["2026-01-17"] }), 201);

    const result = await ok(send("GET", "/opening-days/2026-01-17/result"));
    expect(result.bar).toEqual({
      mainBarOre: 5142525,
      backyardOre: 1148500,
      barSalesOre: 6291025,
      perPayingGuestOre: null,
      perGuestOre: null,
      barExpensesOre: 1500000,
      barResultOre: 4791025,
    });
    // The bar expense is also one of the evening's expenses.
    expect(result.nightExpensesTotalOre).toBe(1500000);
    expect(result.contributionOre).toBe(9325025 - 1500000);
  });

  it("is missing without bar expenses – artist and staff expenses do not count (2026-01-03)", async () => {
    expect(await barOf("2026-01-03")).toMatchObject({
      mainBarOre: 4469000,
      backyardOre: 0,
      barSalesOre: 4469000,
      barExpensesOre: null,
      barResultOre: null,
    });
  });

  it("adds up every category in the group bar and nothing else", async () => {
    await barCategory("Varekøb bar");
    await barCategory("Fadøl");
    await expense("2026-01-17", "Varekøb bar", 1000000);
    await expense("2026-01-17", "Varekøb bar", 500000);
    await expense("2026-01-17", "Fadøl", 250000);
    await expense("2026-01-17", "Personale", 500000);
    await expense("2026-01-17", "DJ-honorar", 300000);

    expect(await barOf("2026-01-17")).toMatchObject({
      barSalesOre: 6291025,
      barExpensesOre: 1750000,
      barResultOre: 6291025 - 1750000,
    });
  });

  it("is missing when the bar sales are missing, but the bar expenses are still shown", async () => {
    await barCategory("Varekøb bar");
    await expense("2026-01-02", "Varekøb bar", 100000);

    expect(await barOf("2026-01-02")).toMatchObject({
      mainBarOre: null,
      backyardOre: null,
      barSalesOre: null,
      barExpensesOre: 100000,
      barResultOre: null,
    });
  });

  it("can be negative (a closed backyard counts as 0 kr.)", async () => {
    await barCategory("Varekøb bar");
    await expense("2026-01-24", "Varekøb bar", 1000000);

    expect(await barOf("2026-01-24")).toMatchObject({
      barSalesOre: 650000,
      barExpensesOre: 1000000,
      barResultOre: -350000,
    });
  });

  it("still counts an expense in a bar category that has been hidden since", async () => {
    await barCategory("Varekøb bar");
    await expense("2026-01-17", "Varekøb bar", 1500000);
    await getDb().update(expenseCategories).set({ isHidden: true }).where(eq(expenseCategories.name, "Varekøb bar"));

    expect(await barOf("2026-01-17")).toMatchObject({ barExpensesOre: 1500000, barResultOre: 4791025 });
  });
});
