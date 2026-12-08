import { and, asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  call,
  futureDate,
  getDb,
  insertOpeningDay,
  loginAs,
  pastDate,
  resetDb,
} from "../support/api";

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

const night1 = () => pastDate(0);
const night2 = () => pastDate(1);
const night3 = () => pastDate(2);

const day = (date: string) => insertOpeningDay(date, { createdBy: manager.user.id });
const url = (date: string, part: string) => `/opening-days/${date}/${part}`;

function putRevenue(actor: Actor, date: string, source: string, body: unknown) {
  return call("PUT", url(date, `revenues/${source}`), { cookie: actor.cookie, body });
}

async function registerRevenues(actor: Actor, date: string, amounts: Record<string, number | "closed">) {
  for (const [source, amount] of Object.entries(amounts)) {
    const body =
      amount === "closed" ? { status: "closed" } : { status: "registered", amountOre: amount };
    expect((await putRevenue(actor, date, source, body)).status).toBe(200);
  }
}

async function historyFor(entityType: string) {
  return getDb()
    .select()
    .from(auditLog)
    .where(eq(auditLog.entityType, entityType))
    .orderBy(asc(auditLog.id));
}

describe("night reports from quickstart V2-V4", () => {
  it("V2: a missing source makes the total provisional (77.782,00 kr.)", async () => {
    await day(night1());
    const date = night1();

    await registerRevenues(shiftManager, date, {
      entrance: 2605000,
      main_bar: 4450700,
      backyard: 722500,
    });
    const missing = await putRevenue(shiftManager, date, "wardrobe", {
      status: "missing",
      missingReason: "Kassen kunne ikke printe",
    });
    expect(missing.status).toBe(200);
    expect(missing.body).toMatchObject({
      source: "wardrobe",
      status: "missing",
      amountOre: null,
      missingReason: "Kassen kunne ikke printe",
      updatedBy: { id: shiftManager.user.id },
    });

    const guests = await call("PUT", url(date, "guest-counts"), {
      cookie: shiftManager.cookie,
      body: { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 },
    });
    expect(guests.status).toBe(200);
    expect(guests.body).toMatchObject({ paying: 600, totalGuests: 675 });

    const cash = await call("PUT", url(date, "cash-count"), {
      cookie: shiftManager.cookie,
      body: { differenceOre: 16500, floatStartOre: 58000, cashTotalOre: 80000 },
    });
    expect(cash.status).toBe(200);
    expect(cash.body).toMatchObject({ differenceOre: 16500, floatStartOre: 58000, cashTotalOre: 80000 });

    const report = await call("PUT", url(date, "night-report"), {
      cookie: shiftManager.cookie,
      body: { moodScore: 4, narrative: "En rolig aften", followUpNotes: "Reparer printeren" },
    });
    expect(report.status).toBe(200);
    expect(report.body).toMatchObject({ exists: true, moodScore: 4, narrative: "En rolig aften" });

    const revenues = await call("GET", url(date, "revenues"), { cookie: manager.cookie });
    expect(revenues.status).toBe(200);
    expect(revenues.body.totalOre).toBe(7778200);
    expect(revenues.body.isProvisional).toBe(true);
    expect(revenues.body.items.map((i: { source: string }) => i.source)).toEqual([
      "entrance",
      "main_bar",
      "backyard",
      "wardrobe",
    ]);
    expect(revenues.body.items[3]).toMatchObject({ status: "missing" });
  });

  it("V3: a closed source counts 0 kr. and is not provisional (73.050,00 kr.)", async () => {
    await day(night2());
    const date = night2();

    await registerRevenues(shiftManager, date, {
      entrance: 2242000,
      main_bar: 4469000,
      backyard: "closed",
      wardrobe: 594000,
    });
    const cash = await call("PUT", url(date, "cash-count"), {
      cookie: shiftManager.cookie,
      body: { differenceOre: -7000, floatStartOre: 69000, cashTotalOre: 167000 },
    });
    expect(cash.status).toBe(200);
    expect(cash.body.differenceOre).toBe(-7000);

    const revenues = await call("GET", url(date, "revenues"), { cookie: shiftManager.cookie });
    expect(revenues.body).toMatchObject({ totalOre: 7305000, isProvisional: false });
    expect(revenues.body.items[2]).toMatchObject({ status: "closed", amountOre: 0 });
    // The cash count never becomes part of the revenue
  });

  it("V4: the øre are kept (93.250,25 kr.)", async () => {
    await day(night3());
    const date = night3();

    await registerRevenues(shiftManager, date, {
      entrance: 2452000,
      main_bar: 5142525,
      backyard: 1148500,
      wardrobe: 582000,
    });

    const revenues = await call("GET", url(date, "revenues"), { cookie: manager.cookie });
    expect(revenues.body).toMatchObject({ totalOre: 9325025, isProvisional: false });
  });

  it("returns all four sources as not_registered before anything is saved", async () => {
    await day(night1());
    const res = await call("GET", url(night1(), "revenues"), { cookie: shiftManager.cookie });

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(4);
    expect(res.body.items.every((i: { status: string }) => i.status === "not_registered")).toBe(true);
    expect(res.body).toMatchObject({ totalOre: null, isProvisional: true });

    const guests = await call("GET", url(night1(), "guest-counts"), { cookie: shiftManager.cookie });
    expect(guests.body).toMatchObject({ paying: null, totalGuests: null, updatedBy: null });
    const report = await call("GET", url(night1(), "night-report"), { cookie: shiftManager.cookie });
    expect(report.body).toMatchObject({ exists: false, moodScore: null });
  });

  it("gives 404 for a date without an opening day", async () => {
    const res = await call("GET", url(night1(), "revenues"), { cookie: manager.cookie });
    expect(res.status).toBe(404);
  });

  it("shows nightReportExists on the evening once the night report is saved", async () => {
    await day(night1());
    const date = night1();
    const search = () =>
      call("GET", `/opening-days?from=${date}&to=${date}`, { cookie: manager.cookie });

    expect((await search()).body.items[0].nightReportExists).toBe(false);
    await call("PUT", url(date, "night-report"), { cookie: shiftManager.cookie, body: { moodScore: 3 } });
    const found = await search();
    expect(found.body.items).toHaveLength(1);
    expect(found.body.items[0]).toMatchObject({ date, nightReportExists: true });
  });
});

describe("validation", () => {
  beforeEach(async () => {
    await day(night1());
  });

  it("requires a reason for missing and rejects an amount on closed", async () => {
    const noReason = await putRevenue(shiftManager, night1(), "wardrobe", { status: "missing" });
    const blankReason = await putRevenue(shiftManager, night1(), "wardrobe", {
      status: "missing",
      missingReason: "  ",
    });
    const closedWithAmount = await putRevenue(shiftManager, night1(), "wardrobe", {
      status: "closed",
      amountOre: 5000,
    });
    const missingWithAmount = await putRevenue(shiftManager, night1(), "wardrobe", {
      status: "missing",
      missingReason: "Ukendt",
      amountOre: 5000,
    });

    for (const res of [noReason, blankReason, closedWithAmount, missingWithAmount]) {
      expect(res.status).toBe(422);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
      expect(res.body.errors.length).toBeGreaterThan(0);
    }
  });

  it("rejects negative and decimal revenue amounts and unknown sources", async () => {
    const negative = await putRevenue(shiftManager, night1(), "entrance", { status: "registered", amountOre: -1 });
    const decimal = await putRevenue(shiftManager, night1(), "entrance", { status: "registered", amountOre: 10.5 });
    const noAmount = await putRevenue(shiftManager, night1(), "entrance", { status: "registered" });
    const unknown = await putRevenue(shiftManager, night1(), "kitchen", { status: "closed" });

    expect([negative.status, decimal.status, noAmount.status, unknown.status]).toEqual([422, 422, 422, 422]);
  });

  it("accepts a negative cash difference but no other negative amounts", async () => {
    const ok = await call("PUT", url(night1(), "cash-count"), {
      cookie: shiftManager.cookie,
      body: { differenceOre: -12345 },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.differenceOre).toBe(-12345);

    for (const body of [{ floatStartOre: -1 }, { cashTotalOre: -100 }, { differenceOre: 1.5 }, { differenceOre: "tekst" }]) {
      const res = await call("PUT", url(night1(), "cash-count"), { cookie: shiftManager.cookie, body });
      expect(res.status).toBe(422);
    }
  });

  it("rejects negative, text and decimal guest counts", async () => {
    for (const body of [{ paying: -1 }, { paying: "tyve" }, { guestList: 2.5 }, { companions: "10" }]) {
      const res = await call("PUT", url(night1(), "guest-counts"), { cookie: shiftManager.cookie, body });
      expect(res.status).toBe(422);
    }
    const none = await call("GET", url(night1(), "guest-counts"), { cookie: shiftManager.cookie });
    expect(none.body.paying).toBeNull();
  });

  it("rejects a mood outside 1-5 and too long text", async () => {
    for (const body of [{ moodScore: 0 }, { moodScore: 6 }, { moodScore: 3.5 }, { moodComment: "x".repeat(501) }]) {
      const res = await call("PUT", url(night1(), "night-report"), { cookie: shiftManager.cookie, body });
      expect(res.status).toBe(422);
    }
  });
});

describe("repeated PUT", () => {
  it("updates the same revenue row", async () => {
    const opening = await day(night1());
    const date = night1();

    await putRevenue(shiftManager, date, "entrance", { status: "registered", amountOre: 100000 });
    await putRevenue(shiftManager, date, "entrance", { status: "registered", amountOre: 125000 });
    await putRevenue(shiftManager, date, "entrance", { status: "missing", missingReason: "Talt forkert" });

    const res = await call("GET", url(date, "revenues"), { cookie: manager.cookie });
    expect(res.body.items.filter((i: { status: string }) => i.status !== "not_registered")).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ status: "missing", amountOre: null, missingReason: "Talt forkert" });

    const rows = await historyFor("revenue");
    expect(new Set(rows.map((r) => r.entityId)).size).toBe(1);
    expect(opening.id).toBeGreaterThan(0);
  });

  it("keeps fields that are not in a partial PUT", async () => {
    await day(night1());
    const date = night1();
    await call("PUT", url(date, "guest-counts"), {
      cookie: shiftManager.cookie,
      body: { paying: 10, guestList: 5, regularPlusOne: 3, companions: 2 },
    });
    const res = await call("PUT", url(date, "guest-counts"), { cookie: shiftManager.cookie, body: { paying: 12 } });
    expect(res.body).toMatchObject({ paying: 12, guestList: 5, regularPlusOne: 3, companions: 2, totalGuests: 22 });

    const cleared = await call("PUT", url(date, "guest-counts"), { cookie: shiftManager.cookie, body: { companions: null } });
    expect(cleared.body).toMatchObject({ companions: null, totalGuests: null });
  });
});

describe("access", () => {
  it("lets the booker read revenues, guest counts and the night report", async () => {
    await day(night1());
    const date = night1();
    await putRevenue(manager, date, "entrance", { status: "registered", amountOre: 1000 });

    for (const part of ["revenues", "guest-counts", "night-report"]) {
      const res = await call("GET", url(date, part), { cookie: booker.cookie });
      expect(res.status).toBe(200);
    }
  });

  it("gives the booker 403 on the cash count and on every PUT", async () => {
    await day(night1());
    const date = night1();

    expect((await call("GET", url(date, "cash-count"), { cookie: booker.cookie })).status).toBe(403);
    expect((await putRevenue(booker, date, "entrance", { status: "closed" })).status).toBe(403);
    for (const [part, body] of [
      ["guest-counts", { paying: 1 }],
      ["cash-count", { differenceOre: 1 }],
      ["night-report", { moodScore: 3 }],
    ] as const) {
      expect((await call("PUT", url(date, part), { cookie: booker.cookie, body })).status).toBe(403);
    }
  });

  it("gives 401 without a session", async () => {
    await day(night1());
    expect((await call("GET", url(night1(), "revenues"))).status).toBe(401);
  });

  it("gives the shift manager 403 after the driftsdato", async () => {
    const date = futureDate(1);
    await day(date);

    expect((await call("GET", url(date, "revenues"), { cookie: shiftManager.cookie })).status).toBe(403);
    expect((await putRevenue(shiftManager, date, "entrance", { status: "closed" })).status).toBe(403);
    expect(
      (await call("PUT", url(date, "night-report"), { cookie: shiftManager.cookie, body: { moodScore: 3 } })).status,
    ).toBe(403);
    // The manager may register ahead
    expect((await putRevenue(manager, date, "entrance", { status: "closed" })).status).toBe(200);
  });

  it("gives the shift manager 403 on closed evenings, while the manager may change them", async () => {
    const date = night2();
    await insertOpeningDay(date, { createdBy: manager.user.id, status: "closed" });

    expect((await putRevenue(shiftManager, date, "entrance", { status: "closed" })).status).toBe(403);
    expect(
      (await call("PUT", url(date, "guest-counts"), { cookie: shiftManager.cookie, body: { paying: 1 } })).status,
    ).toBe(403);
    expect((await call("GET", url(date, "cash-count"), { cookie: shiftManager.cookie })).status).toBe(403);

    expect(
      (await putRevenue(manager, date, "entrance", { status: "registered", amountOre: 5000 })).status,
    ).toBe(200);
    expect((await call("GET", url(date, "cash-count"), { cookie: manager.cookie })).status).toBe(200);
  });
});

describe("history", () => {
  it("writes entries with old and new value for every change", async () => {
    await day(night1());
    const date = night1();

    await putRevenue(shiftManager, date, "entrance", { status: "registered", amountOre: 100000 });
    await putRevenue(manager, date, "entrance", { status: "registered", amountOre: 125000 });

    const revenue = await historyFor("revenue");
    expect(revenue[0]).toMatchObject({ action: "create", userId: shiftManager.user.id, openingDayDate: date });
    expect(revenue[0].newValue).toMatchObject({ source: "entrance", status: "registered", amountOre: 100000 });
    expect(revenue[1]).toMatchObject({
      action: "update",
      field: "amountOre",
      oldValue: 100000,
      newValue: 125000,
      userId: manager.user.id,
    });

    await call("PUT", url(date, "guest-counts"), { cookie: shiftManager.cookie, body: { paying: 10 } });
    await call("PUT", url(date, "guest-counts"), { cookie: shiftManager.cookie, body: { paying: 12 } });
    const guests = await historyFor("guest_counts");
    expect(guests[0].action).toBe("create");
    expect(guests[1]).toMatchObject({ action: "update", field: "paying", oldValue: 10, newValue: 12 });

    await call("PUT", url(date, "cash-count"), { cookie: shiftManager.cookie, body: { differenceOre: -7000 } });
    await call("PUT", url(date, "cash-count"), { cookie: shiftManager.cookie, body: { differenceOre: -6000 } });
    const cash = await historyFor("cash_count");
    expect(cash[1]).toMatchObject({ field: "differenceOre", oldValue: -7000, newValue: -6000 });

    await call("PUT", url(date, "night-report"), { cookie: shiftManager.cookie, body: { moodScore: 3, narrative: "God" } });
    await call("PUT", url(date, "night-report"), { cookie: shiftManager.cookie, body: { moodScore: 5 } });
    const report = await getDb()
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityType, "night_report"), eq(auditLog.action, "update")));
    expect(report).toHaveLength(1);
    expect(report[0]).toMatchObject({ field: "moodScore", oldValue: 3, newValue: 5 });
  });

  it("writes no history for a rejected change", async () => {
    await day(night1());
    await putRevenue(shiftManager, night1(), "entrance", { status: "registered", amountOre: -5 });
    await putRevenue(booker, night1(), "entrance", { status: "closed" });
    expect(await historyFor("revenue")).toHaveLength(0);
  });
});
