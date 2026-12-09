import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { expenseCategories } from "@/server/db/schema";
import {
  auditLog,
  call,
  categoryId,
  getDb,
  insertDj,
  insertEvent,
  insertExpense,
  insertOpeningDay,
  loginAs,
  pastDate,
  resetDb,
} from "../support/api";

// US3 (T085): the booker registers artist expenses, the manager registers and corrects the
// other expenses, also after the evening (US-20, US-07, FR-012, FR-013, FR-015).

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
});

const dayA = () => pastDate(3);
const dayB = () => pastDate(2);

const day = (date: string, status: "planned" | "closed" = "planned") =>
  insertOpeningDay(date, { createdBy: manager.user.id, status });

function createExpense(actor: Actor, body: unknown) {
  return call("POST", "/expenses", { cookie: actor.cookie, body });
}

function listExpenses(actor: Actor, date: string) {
  return call("GET", `/opening-days/${date}/expenses`, { cookie: actor.cookie });
}

async function historyFor(entityType: string) {
  return getDb()
    .select()
    .from(auditLog)
    .where(eq(auditLog.entityType, entityType))
    .orderBy(asc(auditLog.id));
}

async function hideCategory(name: string) {
  const id = await categoryId(name);
  await getDb().update(expenseCategories).set({ isHidden: true }).where(eq(expenseCategories.id, id));
  return id;
}

describe("quickstart V5 steps 1-4", () => {
  it("booker registers a DJ fee for a DJ (step 1)", async () => {
    await day(dayB());
    const alfa = await insertDj("DJ Alfa", "local");

    const res = await createExpense(booker, {
      categoryId: await categoryId("DJ-honorar"),
      amountOre: 800000,
      description: "Honorar",
      djId: alfa.id,
      dates: [dayB()],
    });

    expect(res.status).toBe(201);
    expect(res.body.allocationGroupId).toBeNull();
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      date: dayB(),
      category: { name: "DJ-honorar", group: "artist" },
      amountOre: 800000,
      description: "Honorar",
      dj: { id: alfa.id, name: "DJ Alfa", origin: "local" },
      allocationGroupId: null,
      createdBy: { id: booker.user.id },
    });
  });

  it("splits a hotel of 1.500,00 on two evenings: 750,00 each with the same group (step 2)", async () => {
    await day(dayA());
    await day(dayB());

    // The dates are sorted before the split, whatever order they are sent in.
    const res = await createExpense(booker, {
      categoryId: await categoryId("Hotel"),
      amountOre: 150000,
      dates: [dayB(), dayA()],
    });

    expect(res.status).toBe(201);
    const group = res.body.allocationGroupId;
    expect(group).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.items.map((i: { date: string; amountOre: number }) => [i.date, i.amountOre])).toEqual([
      [dayA(), 75000],
      [dayB(), 75000],
    ]);
    expect(res.body.items.every((i: { allocationGroupId: string }) => i.allocationGroupId === group)).toBe(true);

    const listA = await listExpenses(booker, dayA());
    expect(listA.body).toMatchObject({ date: dayA(), totalOre: 75000 });
  });

  it("gives the first evening the extra øre (1.500,01 = 750,01 + 750,00)", async () => {
    await day(dayA());
    await day(dayB());
    const res = await createExpense(manager, {
      categoryId: await categoryId("Hotel"),
      amountOre: 150001,
      dates: [dayA(), dayB()],
    });
    expect(res.body.items.map((i: { amountOre: number }) => i.amountOre)).toEqual([75001, 75000]);
  });

  it("gives the booker 403 on Personale (step 3)", async () => {
    await day(dayB());
    const res = await createExpense(booker, {
      categoryId: await categoryId("Personale"),
      amountOre: 1200000,
      dates: [dayB()],
    });
    expect(res.status).toBe(403);
    expect((await listExpenses(manager, dayB())).body.items).toHaveLength(0);
  });

  it("lets the manager register Personale on an evening that is over (step 4)", async () => {
    await day(pastDate(10));
    const res = await createExpense(manager, {
      categoryId: await categoryId("Personale"),
      amountOre: 1200000,
      dates: [pastDate(10)],
    });
    expect(res.status).toBe(201);
    expect(res.body.items[0]).toMatchObject({ category: { group: "staff" }, amountOre: 1200000 });
  });
});

describe("what the booker sees", () => {
  it("lists only artist expenses for the booker and all expenses for the manager", async () => {
    const opening = await day(dayB());
    await insertExpense(opening.id, { categoryName: "DJ-honorar", amountOre: 800000, userId: manager.user.id });
    await insertExpense(opening.id, { categoryName: "Hotel", amountOre: 75000, userId: manager.user.id });
    await insertExpense(opening.id, { categoryName: "Personale", amountOre: 1200000, userId: manager.user.id });

    const forBooker = await listExpenses(booker, dayB());
    expect(forBooker.status).toBe(200);
    expect(forBooker.body.items.map((i: { category: { name: string } }) => i.category.name).sort()).toEqual([
      "DJ-honorar",
      "Hotel",
    ]);
    expect(forBooker.body.totalOre).toBe(875000);

    const forManager = await listExpenses(manager, dayB());
    expect(forManager.body.items).toHaveLength(3);
    expect(forManager.body.totalOre).toBe(2075000);
  });

  it("lists only artist categories for the booker", async () => {
    const forBooker = await call("GET", "/expense-categories", { cookie: booker.cookie });
    expect(forBooker.status).toBe(200);
    expect(forBooker.body.map((c: { name: string }) => c.name)).toEqual(["DJ-honorar", "Fly", "Hotel"]);
    expect(forBooker.body.every((c: { group: string }) => c.group === "artist")).toBe(true);

    const forManager = await call("GET", "/expense-categories", { cookie: manager.cookie });
    expect(forManager.body.map((c: { group: string }) => c.group)).toEqual([
      "artist",
      "artist",
      "artist",
      "staff",
      "other",
      "fixed",
    ]);
    expect(forManager.body[0]).toMatchObject({ isHidden: false, isSystem: true, inUse: false });
  });

  it("hides hidden categories unless includeHidden=true and marks categories in use", async () => {
    await hideCategory("Fly");
    const opening = await day(dayB());
    await insertExpense(opening.id, { categoryName: "Hotel", amountOre: 100, userId: manager.user.id });

    const visible = await call("GET", "/expense-categories", { cookie: manager.cookie });
    expect(visible.body.map((c: { name: string }) => c.name)).not.toContain("Fly");

    const all = await call("GET", "/expense-categories?includeHidden=true", { cookie: manager.cookie });
    expect(all.body.find((c: { name: string }) => c.name === "Fly")).toMatchObject({ isHidden: true });
    expect(all.body.find((c: { name: string }) => c.name === "Hotel")).toMatchObject({ inUse: true });

    const notHidden = await call("GET", "/expense-categories?includeHidden=false", { cookie: manager.cookie });
    expect(notHidden.body.map((c: { name: string }) => c.name)).not.toContain("Fly");
  });
});

describe("corrections", () => {
  it("swaps a DJ: new lineup on the event and a new fee on the expense", async () => {
    const opening = await day(dayB());
    const alfa = await insertDj("DJ Alfa", "local");
    const beta = await insertDj("DJ Beta", "international");
    const event = await insertEvent(opening.id, { name: "Klubaften", djIds: [alfa.id] });

    const created = await createExpense(booker, {
      categoryId: await categoryId("DJ-honorar"),
      amountOre: 800000,
      djId: alfa.id,
      dates: [dayB()],
    });
    const expenseId = created.body.items[0].id;

    const lineup = await call("PATCH", `/events/${event.id}`, {
      cookie: booker.cookie,
      body: { djIds: [beta.id] },
    });
    expect(lineup.status).toBe(200);
    expect(lineup.body.djs.map((d: { name: string }) => d.name)).toEqual(["DJ Beta"]);

    const fee = await call("PATCH", `/expenses/${expenseId}`, {
      cookie: booker.cookie,
      body: { djId: beta.id, amountOre: 1100000, description: "DJ Beta i stedet for DJ Alfa" },
    });
    expect(fee.status).toBe(200);
    expect(fee.body).toMatchObject({
      id: expenseId,
      amountOre: 1100000,
      dj: { id: beta.id, name: "DJ Beta" },
      description: "DJ Beta i stedet for DJ Alfa",
    });
    expect((await listExpenses(manager, dayB())).body.totalOre).toBe(1100000);
  });

  it("lets the manager correct and delete any expense; the booker only artist expenses", async () => {
    const opening = await day(dayB());
    const staff = await insertExpense(opening.id, {
      categoryName: "Personale",
      amountOre: 1200000,
      userId: manager.user.id,
    });

    expect(
      (await call("PATCH", `/expenses/${staff.id}`, { cookie: booker.cookie, body: { amountOre: 1 } })).status,
    ).toBe(403);
    expect((await call("DELETE", `/expenses/${staff.id}`, { cookie: booker.cookie })).status).toBe(403);

    const corrected = await call("PATCH", `/expenses/${staff.id}`, {
      cookie: manager.cookie,
      body: { amountOre: 1150000 },
    });
    expect(corrected.status).toBe(200);
    expect(corrected.body.amountOre).toBe(1150000);

    const deleted = await call("DELETE", `/expenses/${staff.id}`, { cookie: manager.cookie });
    expect(deleted.status).toBe(204);
    expect((await listExpenses(manager, dayB())).body.items).toHaveLength(0);
    expect((await call("DELETE", `/expenses/${staff.id}`, { cookie: manager.cookie })).status).toBe(404);
  });

  it("does not let the booker move an artist expense to another group", async () => {
    const opening = await day(dayB());
    const fee = await insertExpense(opening.id, { categoryName: "DJ-honorar", amountOre: 500000, userId: booker.user.id });

    const res = await call("PATCH", `/expenses/${fee.id}`, {
      cookie: booker.cookie,
      body: { categoryId: await categoryId("Personale") },
    });
    expect(res.status).toBe(403);
  });
});

describe("validation", () => {
  beforeEach(async () => {
    await day(dayA());
    await day(dayB());
  });

  it("rejects hidden, fixed and unknown categories", async () => {
    const fly = await hideCategory("Fly");

    const hidden = await createExpense(manager, { categoryId: fly, amountOre: 100000, dates: [dayB()] });
    const fixed = await createExpense(manager, {
      categoryId: await categoryId("Husleje"),
      amountOre: 100000,
      dates: [dayB()],
    });
    const unknown = await createExpense(manager, { categoryId: 9999, amountOre: 100000, dates: [dayB()] });

    for (const res of [hidden, fixed, unknown]) {
      expect(res.status).toBe(422);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
      expect(res.body.errors[0].path).toBe("categoryId");
    }

    const created = await createExpense(manager, { categoryId: await categoryId("Hotel"), amountOre: 100, dates: [dayB()] });
    const moveToFixed = await call("PATCH", `/expenses/${created.body.items[0].id}`, {
      cookie: manager.cookie,
      body: { categoryId: await categoryId("Husleje") },
    });
    expect(moveToFixed.status).toBe(422);
  });

  it("rejects negative, decimal and text amounts", async () => {
    const hotel = await categoryId("Hotel");
    for (const amountOre of [-1, 10.5, "1500", "tekst", null]) {
      const res = await createExpense(manager, { categoryId: hotel, amountOre, dates: [dayB()] });
      expect(res.status, String(amountOre)).toBe(422);
    }
    const created = await createExpense(manager, { categoryId: hotel, amountOre: 100, dates: [dayB()] });
    const patch = await call("PATCH", `/expenses/${created.body.items[0].id}`, {
      cookie: manager.cookie,
      body: { amountOre: -100 },
    });
    expect(patch.status).toBe(422);
    const empty = await call("PATCH", `/expenses/${created.body.items[0].id}`, { cookie: manager.cookie, body: {} });
    expect(empty.status).toBe(422);
  });

  it("requires 1-7 different dates that are all opening days", async () => {
    const hotel = await categoryId("Hotel");
    const eight = Array.from({ length: 8 }, (_, i) => pastDate(20 + i));

    expect((await createExpense(manager, { categoryId: hotel, amountOre: 100, dates: [] })).status).toBe(422);
    expect((await createExpense(manager, { categoryId: hotel, amountOre: 100, dates: eight })).status).toBe(422);
    expect(
      (await createExpense(manager, { categoryId: hotel, amountOre: 100, dates: [dayB(), dayB()] })).status,
    ).toBe(422);
    expect(
      (await createExpense(manager, { categoryId: hotel, amountOre: 100, dates: ["2026-02-30"] })).status,
    ).toBe(422);

    // A date without an opening day: nothing is saved, also not on the valid date.
    const missingDay = await createExpense(manager, {
      categoryId: hotel,
      amountOre: 100,
      dates: [dayB(), pastDate(40)],
    });
    expect(missingDay.status).toBe(404);
    expect((await listExpenses(manager, dayB())).body.items).toHaveLength(0);
  });

  it("rejects too long descriptions, unknown DJs and unknown fields", async () => {
    const hotel = await categoryId("Hotel");
    const long = await createExpense(manager, {
      categoryId: hotel,
      amountOre: 100,
      description: "x".repeat(201),
      dates: [dayB()],
    });
    const unknownDj = await createExpense(manager, { categoryId: hotel, amountOre: 100, djId: 9999, dates: [dayB()] });
    const extraField = await createExpense(manager, { categoryId: hotel, amountOre: 100, dates: [dayB()], vat: 25 });

    expect(long.status).toBe(422);
    expect(unknownDj.status).toBe(422);
    expect(unknownDj.body.errors[0].path).toBe("djId");
    expect(extraField.status).toBe(422);
  });
});

describe("access", () => {
  it("gives the booker 403 on expenses on a closed evening, while the manager may change them", async () => {
    const closed = await day(dayA(), "closed");
    const fee = await insertExpense(closed.id, { categoryName: "DJ-honorar", amountOre: 800000, userId: manager.user.id });
    const djFee = await categoryId("DJ-honorar");

    expect((await createExpense(booker, { categoryId: djFee, amountOre: 100, dates: [dayA()] })).status).toBe(403);
    expect(
      (await call("PATCH", `/expenses/${fee.id}`, { cookie: booker.cookie, body: { amountOre: 1 } })).status,
    ).toBe(403);
    expect((await call("DELETE", `/expenses/${fee.id}`, { cookie: booker.cookie })).status).toBe(403);
    // The booker may still read the artist expenses of the closed evening.
    expect((await listExpenses(booker, dayA())).status).toBe(200);

    expect((await createExpense(manager, { categoryId: djFee, amountOre: 100, dates: [dayA()] })).status).toBe(201);
    expect(
      (await call("PATCH", `/expenses/${fee.id}`, { cookie: manager.cookie, body: { amountOre: 750000 } })).status,
    ).toBe(200);
  });

  it("gives the booker 403 when one of several dates is closed", async () => {
    await day(dayA(), "closed");
    await day(dayB());
    const res = await createExpense(booker, {
      categoryId: await categoryId("Hotel"),
      amountOre: 150000,
      dates: [dayA(), dayB()],
    });
    expect(res.status).toBe(403);
    expect((await listExpenses(booker, dayB())).body.items).toHaveLength(0);
  });

  it("gives the shift manager 403 and 401 without a session", async () => {
    await day(dayB());
    expect((await listExpenses(shiftManager, dayB())).status).toBe(403);
    expect((await call("GET", "/expense-categories", { cookie: shiftManager.cookie })).status).toBe(403);
    expect(
      (await createExpense(shiftManager, { categoryId: await categoryId("Hotel"), amountOre: 1, dates: [dayB()] }))
        .status,
    ).toBe(403);
    expect((await call("GET", `/opening-days/${dayB()}/expenses`)).status).toBe(401);
  });

  it("gives 404 for a date without an opening day and for an unknown expense", async () => {
    expect((await listExpenses(manager, pastDate(50))).status).toBe(404);
    expect(
      (await call("PATCH", "/expenses/9999", { cookie: manager.cookie, body: { amountOre: 1 } })).status,
    ).toBe(404);
  });
});

describe("history", () => {
  it("writes create, update and delete entries for expenses", async () => {
    await day(dayA());
    await day(dayB());
    const created = await createExpense(booker, {
      categoryId: await categoryId("Hotel"),
      amountOre: 150000,
      dates: [dayA(), dayB()],
    });
    const [first] = created.body.items;

    await call("PATCH", `/expenses/${first.id}`, { cookie: manager.cookie, body: { amountOre: 80000 } });
    await call("DELETE", `/expenses/${first.id}`, { cookie: manager.cookie });

    const rows = await historyFor("expense");
    const creates = rows.filter((r) => r.action === "create");
    expect(creates).toHaveLength(2);
    expect(creates.map((r) => r.openingDayDate)).toEqual([dayA(), dayB()]);
    expect(creates[0]).toMatchObject({ userId: booker.user.id, entityId: String(first.id) });
    expect(creates[0].newValue).toMatchObject({ amountOre: 75000, allocationGroupId: created.body.allocationGroupId });

    const update = rows.find((r) => r.action === "update");
    expect(update).toMatchObject({
      field: "amountOre",
      oldValue: 75000,
      newValue: 80000,
      userId: manager.user.id,
      openingDayDate: dayA(),
    });

    const del = rows.find((r) => r.action === "delete");
    expect(del).toMatchObject({ userId: manager.user.id, entityId: String(first.id) });
    expect(del!.oldValue).toMatchObject({ amountOre: 80000 });
  });

  it("writes no history for a rejected change", async () => {
    await day(dayB());
    await createExpense(booker, { categoryId: await categoryId("Personale"), amountOre: 1, dates: [dayB()] });
    await createExpense(manager, { categoryId: await categoryId("Hotel"), amountOre: -1, dates: [dayB()] });
    expect(await historyFor("expense")).toHaveLength(0);
  });
});
