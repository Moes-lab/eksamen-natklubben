import { and, asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { expenseCategories } from "@/server/db/schema";
import {
  auditLog,
  call,
  categoryId,
  getDb,
  insertOpeningDay,
  loginAs,
  resetDb,
  type Json,
} from "../support/api";

// US4 (T093): fixed costs per month and the share per opening day (FR-037, FR-015, FR-030,
// quickstart V5 steps 5–6).

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;

const JANUARY_DAYS = ["2026-01-02", "2026-01-03", "2026-01-17", "2026-01-30"];

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  for (const date of JANUARY_DAYS) await insertOpeningDay(date, { createdBy: manager.user.id });
});

const getMonth = (month: string, actor: Actor = manager) =>
  call("GET", `/fixed-costs?month=${month}`, { cookie: actor.cookie });
const create = (body: unknown, actor: Actor = manager) =>
  call("POST", "/fixed-costs", { cookie: actor.cookie, body });
const update = (id: number | string, body: unknown, actor: Actor = manager) =>
  call("PATCH", `/fixed-costs/${id}`, { cookie: actor.cookie, body });
const remove = (id: number | string, actor: Actor = manager) =>
  call("DELETE", `/fixed-costs/${id}`, { cookie: actor.cookie });

/** Husleje for January 2026 (quickstart V5 step 5). */
async function rent(amountOre = 6000000, extra: Record<string, unknown> = {}): Promise<Json> {
  const res = await create({ month: "2026-01", categoryId: await categoryId("Husleje"), amountOre, ...extra });
  expect(res.status).toBe(201);
  return res.body;
}

/** A further category in the group fixed (only Husleje is seeded). */
async function fixedCategory(name: string, isHidden = false): Promise<number> {
  const [row] = await getDb().insert(expenseCategories).values({ name, group: "fixed", isHidden }).returning();
  return row.id;
}

function history(entityType: string) {
  return getDb().select().from(auditLog).where(eq(auditLog.entityType, entityType)).orderBy(asc(auditLog.id));
}

describe("createFixedCost and getFixedCostsForMonth", () => {
  it("Husleje 60.000,00 for 2026-01 gives 4 opening days and 15.000,00 per day (V5 step 5)", async () => {
    const created = await rent(6000000, { note: "Januar" });

    expect(created).toMatchObject({
      id: expect.any(Number),
      month: "2026-01",
      category: { id: await categoryId("Husleje"), name: "Husleje", group: "fixed" },
      amountOre: 6000000,
      note: "Januar",
      updatedBy: { id: manager.user.id },
      updatedAt: expect.any(String),
    });

    const res = await getMonth("2026-01");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ month: "2026-01", totalOre: 6000000, openingDayCount: 4, sharePerDayOre: 1500000 });
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ id: created.id, amountOre: 6000000, note: "Januar" });
  });

  it("several fixed costs add up, and the base share is rounded down", async () => {
    await rent(6000000);
    const insurance = await create({ month: "2026-01", categoryId: await fixedCategory("Forsikring"), amountOre: 100001 });
    expect(insurance.status).toBe(201);

    const { body } = await getMonth("2026-01");
    expect(body.items.map((i: Json) => i.category.name)).toEqual(["Forsikring", "Husleje"]);
    expect(body).toMatchObject({ totalOre: 6100001, openingDayCount: 4, sharePerDayOre: 1525000 });
  });

  it("a month without opening days has no share", async () => {
    expect((await getMonth("2026-03")).body).toEqual({
      month: "2026-03",
      items: [],
      totalOre: 0,
      openingDayCount: 0,
      sharePerDayOre: null,
    });
  });

  it("a blank note is saved as null", async () => {
    expect((await rent(6000000, { note: "   " })).note).toBeNull();
  });
});

describe("rules", () => {
  it("the same month and category again gives 409; another month is fine", async () => {
    await rent();
    const husleje = await categoryId("Husleje");

    expect((await create({ month: "2026-01", categoryId: husleje, amountOre: 1 })).status).toBe(409);
    expect((await create({ month: "2026-02", categoryId: husleje, amountOre: 1 })).status).toBe(201);
  });

  it("only visible categories in the group fixed can be used", async () => {
    for (const id of [await categoryId("Personale"), 99999, await fixedCategory("Gammel leje", true)]) {
      const res = await create({ month: "2026-01", categoryId: id, amountOre: 100 });
      expect(res.status).toBe(422);
      expect(res.body.errors[0].path).toBe("categoryId");
    }
  });

  it("invalid values give 422", async () => {
    const husleje = await categoryId("Husleje");
    const bad = [
      { month: "2026-1", categoryId: husleje, amountOre: 100 },
      { month: "2026-13", categoryId: husleje, amountOre: 100 },
      { month: "2026-01", categoryId: husleje, amountOre: -1 },
      { month: "2026-01", categoryId: husleje, amountOre: 1.5 },
      { month: "2026-01", categoryId: husleje, amountOre: 100, note: "x".repeat(201) },
      { month: "2026-01", categoryId: husleje, amountOre: 100, extra: true },
      { month: "2026-01", amountOre: 100 },
    ];
    for (const body of bad) expect((await create(body)).status).toBe(422);

    expect((await call("GET", "/fixed-costs", { cookie: manager.cookie })).status).toBe(422);
    expect((await getMonth("januar")).status).toBe(422);
  });

  it("PATCH accepts amount and note only, and at least one field", async () => {
    const created = await rent();
    expect((await update(created.id, {})).status).toBe(422);
    expect((await update(created.id, { month: "2026-02" })).status).toBe(422);
    expect((await update(created.id, { amountOre: -5 })).status).toBe(422);
  });

  it("PATCH and DELETE of an unknown fixed cost give 404", async () => {
    expect((await update(99999, { amountOre: 1 })).status).toBe(404);
    expect((await remove(99999)).status).toBe(404);
  });
});

describe("updateFixedCost and deleteFixedCost", () => {
  it("PATCH changes amount and note, and the share follows", async () => {
    const created = await rent();

    const res = await update(created.id, { amountOre: 4000000, note: "Ny aftale" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: created.id, month: "2026-01", amountOre: 4000000, note: "Ny aftale" });
    expect((await getMonth("2026-01")).body.sharePerDayOre).toBe(1000000);
  });

  it("DELETE removes the fixed cost; without fixed costs the evening has no share", async () => {
    const created = await rent();

    expect((await remove(created.id)).status).toBe(204);
    expect((await getMonth("2026-01")).body).toMatchObject({ items: [], totalOre: 0, openingDayCount: 4 });
    const result = await call("GET", "/opening-days/2026-01-03/result", { cookie: manager.cookie });
    expect(result.body).toMatchObject({ fixedCostShareOre: null, fullResultOre: null });
  });

  it("history entries for create, update and delete have affects_month", async () => {
    const created = await rent(6000000, { note: "Januar" });
    await update(created.id, { amountOre: 6500000, note: null });
    await remove(created.id);

    const entries = await history("fixed_cost");
    expect(entries.map((e) => [e.action, e.field])).toEqual([
      ["create", null],
      ["update", "amountOre"],
      ["update", "note"],
      ["delete", null],
    ]);
    for (const entry of entries) {
      expect(entry).toMatchObject({
        entityId: String(created.id),
        affectsMonth: "2026-01-01",
        openingDayDate: null,
        userId: manager.user.id,
      });
    }
    expect(entries[1]).toMatchObject({ oldValue: 6000000, newValue: 6500000 });
  });
});

describe("share per opening day", () => {
  it("the shares add up exactly to the month's amount", async () => {
    await rent(6000001);

    const { body } = await call("GET", "/reports/period?from=2026-01-01&to=2026-01-31", { cookie: manager.cookie });
    expect(body.days.map((d: Json) => d.fixedCostShareOre)).toEqual([1500001, 1500000, 1500000, 1500000]);
    expect(body.totals.fixedCostShareOre).toBe(6000001);
  });

  it("a new opening day in the month changes the share and is in the history (V5 step 6)", async () => {
    await rent(6000000);
    const before = await call("GET", "/opening-days/2026-01-03/result", { cookie: manager.cookie });
    expect(before.body.fixedCostShareOre).toBe(1500000);

    const created = await call("POST", "/opening-days", {
      cookie: manager.cookie,
      body: { date: "2026-01-24", events: [{ name: "Klubaften", type: "club_night" }] },
    });
    expect(created.status).toBe(201);

    expect((await getMonth("2026-01")).body).toMatchObject({ openingDayCount: 5, sharePerDayOre: 1200000 });
    const after = await call("GET", "/opening-days/2026-01-03/result", { cookie: manager.cookie });
    expect(after.body.fixedCostShareOre).toBe(1200000);

    const [entry] = await getDb()
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityType, "opening_day"), eq(auditLog.openingDayDate, "2026-01-24")));
    expect(entry.affectsMonth).toBe("2026-01-01");
  });
});

describe("access", () => {
  it("shift manager and booker get 403", async () => {
    const created = await rent();
    const husleje = await categoryId("Husleje");
    for (const actor of [shiftManager, booker]) {
      expect((await getMonth("2026-01", actor)).status).toBe(403);
      expect((await create({ month: "2026-02", categoryId: husleje, amountOre: 1 }, actor)).status).toBe(403);
      expect((await update(created.id, { amountOre: 1 }, actor)).status).toBe(403);
      expect((await remove(created.id, actor)).status).toBe(403);
    }
  });
});
