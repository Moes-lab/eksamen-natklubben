import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  call,
  categoryId,
  getDb,
  insertExpense,
  insertFixedCost,
  insertOpeningDay,
  loginAs,
  resetDb,
  type ApiResponse,
  type Json,
} from "../support/api";

// US8 (T134): the manager adds, renames, hides and deletes expense categories (US-08, FR-014,
// quickstart V11 steps 1–2). A used or seeded category can only be hidden, so old figures
// never change.

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;

const V11 = "2026-01-17";
const IN_USE = "Kategorien er brugt og kan kun skjules";

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
});

const send = (actor: Actor, method: string, path: string, body?: unknown) =>
  call(method, path, { cookie: actor.cookie, body });

/** Checks the status and returns the body. */
async function ok(response: Promise<ApiResponse>, status = 200): Promise<Json> {
  const res = await response;
  expect(res.status, `${status} expected: ${JSON.stringify(res.body)}`).toBe(status);
  return res.body;
}

const createCategory = (body: unknown, actor = manager) => send(actor, "POST", "/expense-categories", body);
const updateCategory = (id: number, body: unknown, actor = manager) =>
  send(actor, "PATCH", `/expense-categories/${id}`, body);
const deleteCategory = (id: number, actor = manager) => send(actor, "DELETE", `/expense-categories/${id}`);
const listCategories = (query = "") => ok(send(manager, "GET", `/expense-categories${query}`));
const createExpense = (body: unknown) => send(manager, "POST", "/expenses", body);
const names = (list: Json[]): string[] => list.map((c) => c.name);

const openingDay = (date: string) => insertOpeningDay(date, { createdBy: manager.user.id });

describe("createExpenseCategory (quickstart V11 step 1)", () => {
  it("a new category can be used at once", async () => {
    const created = await ok(createCategory({ name: "Varekøb bar", group: "bar" }), 201);
    expect(created).toEqual({
      id: expect.any(Number),
      name: "Varekøb bar",
      group: "bar",
      isHidden: false,
      isSystem: false,
      inUse: false,
    });

    // Sorted by group (artist, staff, bar, other, fixed) and name.
    expect(names(await listCategories())).toEqual([
      "DJ-honorar",
      "Fly",
      "Hotel",
      "Personale",
      "Varekøb bar",
      "Øvrige",
      "Husleje",
    ]);

    await openingDay(V11);
    const expense = await ok(createExpense({ categoryId: created.id, amountOre: 1500000, dates: [V11] }), 201);
    expect(expense.items[0].category).toEqual({ id: created.id, name: "Varekøb bar", group: "bar" });
    expect((await listCategories()).find((c: Json) => c.id === created.id).inUse).toBe(true);
  });

  it("cleans up the spaces and rejects a name that exists, regardless of case (409)", async () => {
    expect((await ok(createCategory({ name: "  Varekøb   bar ", group: "bar" }), 201)).name).toBe("Varekøb bar");

    const clash = await createCategory({ name: "VAREKØB BAR", group: "other" });
    expect(clash.status).toBe(409);
    expect(clash.body.title).toBe("Der findes allerede en kategori med det navn.");
    expect((await createCategory({ name: "dj-HONORAR", group: "artist" })).status).toBe(409);
  });

  it("validates the name (1–60 characters) and the group (422)", async () => {
    for (const body of [
      { name: "", group: "bar" },
      { name: "   ", group: "bar" },
      { name: "x".repeat(61), group: "bar" },
      { name: "Varekøb bar", group: "drinks" },
      { name: "Varekøb bar" },
      { group: "bar" },
      { name: 42, group: "bar" },
      { name: "Varekøb bar", group: "bar", isHidden: true },
    ]) {
      expect((await createCategory(body)).status, JSON.stringify(body)).toBe(422);
    }
    expect((await ok(createCategory({ name: "x".repeat(60), group: "other" }), 201)).name).toHaveLength(60);
  });
});

describe("updateExpenseCategory", () => {
  it("renames a category, also a seeded one, and old expenses show the new name", async () => {
    const day = await openingDay(V11);
    await insertExpense(day.id, { categoryName: "Øvrige", amountOre: 50000, userId: manager.user.id });
    const id = await categoryId("Øvrige");

    const renamed = await ok(updateCategory(id, { name: "Øvrige udgifter" }));
    expect(renamed).toEqual({ id, name: "Øvrige udgifter", group: "other", isHidden: false, isSystem: true, inUse: true });

    const expenses = await ok(send(manager, "GET", `/opening-days/${V11}/expenses`));
    expect(expenses.items[0].category).toEqual({ id, name: "Øvrige udgifter", group: "other" });
  });

  it("rejects the name of another category (409); a new spelling of its own name is fine", async () => {
    const fly = await categoryId("Fly");
    const clash = await updateCategory(fly, { name: "hotel" });
    expect(clash.status).toBe(409);
    expect(clash.body.title).toBe("Der findes allerede en kategori med det navn.");
    expect((await ok(updateCategory(fly, { name: "FLY" }))).name).toBe("FLY");
  });

  it("validates the changes (422) and gives 404 for an unknown category", async () => {
    const fly = await categoryId("Fly");
    for (const body of [{}, { name: "" }, { name: "x".repeat(61) }, { isHidden: "yes" }, { group: "bar" }]) {
      expect((await updateCategory(fly, body)).status, JSON.stringify(body)).toBe(422);
    }
    expect((await updateCategory(999999, { name: "Ny" })).status).toBe(404);
  });
});

describe("hide and show (quickstart V11 step 2)", () => {
  it("a hidden category cannot be chosen for new expenses, and old expenses keep it", async () => {
    await openingDay(V11);
    await openingDay("2026-01-24");
    const bar = await ok(createCategory({ name: "Varekøb bar", group: "bar" }), 201);
    await ok(createExpense({ categoryId: bar.id, amountOre: 1500000, dates: [V11] }), 201);

    const hidden = await ok(updateCategory(bar.id, { isHidden: true }));
    expect(hidden).toMatchObject({ isHidden: true, inUse: true });
    expect(names(await listCategories())).not.toContain("Varekøb bar");
    expect(names(await listCategories("?includeHidden=true"))).toContain("Varekøb bar");

    const refused = await createExpense({ categoryId: bar.id, amountOre: 10000, dates: ["2026-01-24"] });
    expect(refused.status).toBe(422);
    expect(refused.body.errors).toEqual([{ path: "categoryId", message: "Kategorien er skjult og kan ikke vælges." }]);

    // 2026-01-17 still shows the expense, in the list and in the result.
    const expenses = await ok(send(manager, "GET", `/opening-days/${V11}/expenses`));
    expect(expenses.items.map((e: Json) => [e.category.name, e.amountOre])).toEqual([["Varekøb bar", 1500000]]);
    const result = await ok(send(manager, "GET", `/opening-days/${V11}/result`));
    expect(result.expensesByCategory).toEqual([
      { category: { id: bar.id, name: "Varekøb bar", group: "bar" }, amountOre: 1500000 },
    ]);
    expect(result.nightExpensesTotalOre).toBe(1500000);

    // Shown again, it can be chosen.
    expect((await ok(updateCategory(bar.id, { isHidden: false }))).isHidden).toBe(false);
    await ok(createExpense({ categoryId: bar.id, amountOre: 10000, dates: ["2026-01-24"] }), 201);
  });

  it("a hidden category for fixed costs cannot be chosen for a new month", async () => {
    const rent = await categoryId("Husleje");
    await ok(updateCategory(rent, { isHidden: true }));
    const res = await send(manager, "POST", "/fixed-costs", { month: "2026-02", categoryId: rent, amountOre: 100 });
    expect(res.status).toBe(422);
  });
});

describe("deleteExpenseCategory", () => {
  it("deletes an unused category that the manager added", async () => {
    const flowers = await ok(createCategory({ name: "Blomster", group: "other" }), 201);
    expect((await deleteCategory(flowers.id)).status).toBe(204);
    expect(names(await listCategories("?includeHidden=true"))).not.toContain("Blomster");
    expect((await deleteCategory(flowers.id)).status).toBe(404);
  });

  it("a used category gives 409 'Kategorien er brugt og kan kun skjules' and stays (quickstart V11 step 2)", async () => {
    await openingDay(V11);
    const bar = await ok(createCategory({ name: "Varekøb bar", group: "bar" }), 201);
    await ok(createExpense({ categoryId: bar.id, amountOre: 1500000, dates: [V11] }), 201);

    const res = await deleteCategory(bar.id);
    expect(res.status).toBe(409);
    expect(res.body.title).toBe(IN_USE);
    expect(names(await listCategories())).toContain("Varekøb bar");
  });

  it("a category used only by a fixed cost is in use too", async () => {
    const insurance = await ok(createCategory({ name: "Forsikring", group: "fixed" }), 201);
    await insertFixedCost("2026-01-01", { categoryName: "Forsikring", amountOre: 250000, userId: manager.user.id });

    const res = await deleteCategory(insurance.id);
    expect(res.status).toBe(409);
    expect(res.body.title).toBe(IN_USE);
  });

  it("a seeded category can only be hidden, also when it is not used", async () => {
    const fly = await categoryId("Fly");
    const res = await deleteCategory(fly);
    expect(res.status).toBe(409);
    expect(res.body.title).toMatch(/kan kun skjules/);
    expect((await ok(updateCategory(fly, { isHidden: true }))).isHidden).toBe(true);
  });
});

describe("access and history", () => {
  it("only the manager may add, change and delete categories", async () => {
    const fly = await categoryId("Fly");
    for (const actor of [booker, shiftManager]) {
      expect((await createCategory({ name: "Ny", group: "other" }, actor)).status).toBe(403);
      expect((await updateCategory(fly, { isHidden: true }, actor)).status).toBe(403);
      expect((await deleteCategory(fly, actor)).status).toBe(403);
    }
    expect(names(await listCategories("?includeHidden=true"))).not.toContain("Ny");
  });

  it("every change is in the history with old and new value (FR-030)", async () => {
    const created = await ok(createCategory({ name: "Varekøb bar", group: "bar" }), 201);
    await ok(updateCategory(created.id, { name: "Varekøb til bar", isHidden: true }));
    expect((await deleteCategory(created.id)).status).toBe(204);

    const entries = await getDb()
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityType, "expense_category"))
      .orderBy(asc(auditLog.id));
    expect(entries.map((e) => [e.action, e.field, e.oldValue, e.newValue])).toEqual([
      ["create", null, null, { name: "Varekøb bar", group: "bar", isHidden: false }],
      ["update", "name", "Varekøb bar", "Varekøb til bar"],
      ["update", "isHidden", false, true],
      ["delete", null, { name: "Varekøb til bar", group: "bar", isHidden: true }, null],
    ]);
    expect(entries.every((e) => e.userId === manager.user.id && e.entityId === String(created.id))).toBe(true);
  });
});
