import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  call,
  futureDate,
  getDb,
  insertCashCount,
  insertDj,
  insertEvent,
  insertExpense,
  insertFixedCost,
  insertGuestCounts,
  insertNightReport,
  insertOpeningDay,
  insertOrganizer,
  insertRevenue,
  loginAs,
  openingDays,
  resetDb,
  type Json,
} from "../support/api";

// US6 (T117): what is missing, closing an evening and corrections before and after closing
// (quickstart V8 and V2, US-17, US-18, FR-010, FR-011, data-model.md Tilstande → Komplet, Å-04).

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let shiftManager: Actor;
let booker: Actor;
let days: Awaited<ReturnType<typeof seedJanuary>>;

const V8 = "2026-01-03";
const V2 = "2026-01-30";
const CLOSED = "Aftenen er afsluttet. Kun en manager kan ændre den.";
const OUTSIDE_SCOPE = "Aftenen ligger uden for det, din rolle har adgang til.";
const INCOMPLETE = "Aftenen kan ikke afsluttes, før det manglende er udfyldt.";

const V8_MISSING = [
  { code: "guest_counts_incomplete", label: "Gæstetal: ikke registreret", blocksClosing: true },
  { code: "night_report_incomplete", label: "Night report: ikke udfyldt", blocksClosing: true },
];

/**
 * January 2026 after quickstart V3–V6 and before V8: five evenings and Husleje 60.000,00 for the
 * month, so each evening's share is 12.000,00. 2026-01-03 has revenues, cash count and
 * expenses, but no guest counts and no night report.
 */
async function seedJanuary() {
  const by = manager.user.id;
  const crewA = await insertOrganizer("Crew A");
  const crewB = await insertOrganizer("Crew B");
  const alfa = await insertDj("DJ Alfa", "local");

  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by });
  await insertEvent(d02.id, { name: "Klubaften", organizerId: crewA.id });
  await insertExpense(d02.id, { categoryName: "Hotel", amountOre: 75000, userId: by });

  const d03 = await insertOpeningDay(V8, { createdBy: by, ageLimit: 18, entrancePriceOre: 6000 });
  await insertEvent(d03.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });
  await insertRevenue(d03.id, "entrance", 2242000, by);
  await insertRevenue(d03.id, "main_bar", 4469000, by);
  await insertRevenue(d03.id, "backyard", 0, by, "closed");
  await insertRevenue(d03.id, "wardrobe", 594000, by);
  await insertCashCount(d03.id, { differenceOre: -7000, floatStartOre: 69000, cashTotalOre: 167000 }, by);
  await insertExpense(d03.id, { categoryName: "DJ-honorar", amountOre: 800000, djId: alfa.id, userId: by });
  await insertExpense(d03.id, { categoryName: "Hotel", amountOre: 75000, userId: by });
  await insertExpense(d03.id, { categoryName: "Personale", amountOre: 1200000, userId: by });

  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by });
  await insertEvent(d17.id, { name: "Metalkoncert", type: "early_event", organizerId: crewB.id });
  await insertEvent(d17.id, { name: "Klubaften", organizerId: crewB.id });
  await insertRevenue(d17.id, "entrance", 2452000, by);
  await insertRevenue(d17.id, "main_bar", 5142525, by);
  await insertRevenue(d17.id, "backyard", 1148500, by);
  await insertRevenue(d17.id, "wardrobe", 582000, by);

  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by });
  await insertEvent(d24.id, { name: "Klubaften", organizerId: crewB.id });

  // Quickstart V2 before the shift manager registers the rest of the evening
  const d30 = await insertOpeningDay(V2, { createdBy: by });
  await insertEvent(d30.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });
  await insertRevenue(d30.id, "entrance", 2605000, by);
  await insertRevenue(d30.id, "main_bar", 4450700, by);
  await insertRevenue(d30.id, "backyard", 722500, by);
  await insertGuestCounts(d30.id, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 }, by);

  await insertFixedCost("2026-01-01", { amountOre: 6000000, userId: by });
  return { d03, d17, crewA };
}

/** Guest counts, cash count and night report, all filled in. */
async function registerTheRest(openingDayId: number) {
  const by = manager.user.id;
  await insertGuestCounts(openingDayId, { paying: 300, guestList: 20, regularPlusOne: 10, companions: 5 }, by);
  await insertCashCount(openingDayId, { differenceOre: 0, floatStartOre: 50000, cashTotalOre: 90000 }, by);
  await insertNightReport(openingDayId, { moodScore: 3, narrative: "Stille aften." }, by);
}

/** Everything an evening needs to be closed, except an event. */
async function registerEverything(openingDayId: number) {
  const by = manager.user.id;
  await insertRevenue(openingDayId, "entrance", 1000000, by);
  await insertRevenue(openingDayId, "main_bar", 2000000, by);
  await insertRevenue(openingDayId, "backyard", 0, by, "closed");
  await insertRevenue(openingDayId, "wardrobe", 200000, by);
  await registerTheRest(openingDayId);
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  shiftManager = await loginAs("shift_manager");
  booker = await loginAs("booker");
  days = await seedJanuary();
});

const completeness = (date: string, actor: Actor) =>
  call("GET", `/opening-days/${date}/completeness`, { cookie: actor.cookie });
const close = (date: string, actor: Actor) => call("POST", `/opening-days/${date}/close`, { cookie: actor.cookie });
const put = (date: string, part: string, body: unknown, actor: Actor) =>
  call("PUT", `/opening-days/${date}/${part}`, { cookie: actor.cookie, body });
const result = (date: string) => call("GET", `/opening-days/${date}/result`, { cookie: manager.cookie });

async function dayRow(date: string) {
  const [row] = await getDb().select().from(openingDays).where(eq(openingDays.date, date));
  return row;
}

function closeEntries(date: string) {
  return getDb()
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.action, "close"), eq(auditLog.openingDayDate, date)));
}

describe("closeOpeningDay and getCompleteness (quickstart V8)", () => {
  it("step 1: closing an incomplete evening gives 409 with the guest counts and the night report", async () => {
    const res = await close(V8, shiftManager);

    expect(res.status).toBe(409);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(res.body.title).toBe(INCOMPLETE);
    expect(res.body.missing).toEqual(V8_MISSING);
    expect((await dayRow(V8)).status).toBe("planned");
    expect(await closeEntries(V8)).toHaveLength(0);
  });

  it("getCompleteness shows the same items and that the evening cannot be closed yet", async () => {
    for (const actor of [shiftManager, manager]) {
      const res = await completeness(V8, actor);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ date: V8, canClose: false, missing: V8_MISSING });
    }
  });

  it("steps 2–5: fill in, correct, close, and only the manager can correct afterwards", async () => {
    // Step 2: the missing parts and a correction before closing change the result at once
    expect(
      (await put(V8, "guest-counts", { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 }, shiftManager))
        .status,
    ).toBe(200);
    expect((await put(V8, "night-report", { moodScore: 4, narrative: "Fuldt hus fra midnat." }, shiftManager)).status).toBe(
      200,
    );
    expect((await put(V8, "revenues/entrance", { status: "registered", amountOre: 2252000 }, shiftManager)).status).toBe(
      200,
    );
    expect((await result(V8)).body).toMatchObject({
      status: "planned",
      revenueTotalOre: 7315000,
      fullResultOre: 4040000,
      isProvisional: false,
    });
    expect((await completeness(V8, shiftManager)).body).toEqual({ date: V8, canClose: true, missing: [] });

    // Step 3: closing succeeds with user and time
    const closed = await close(V8, shiftManager);
    expect(closed.status).toBe(200);
    expect(closed.body).toMatchObject({
      date: V8,
      status: "closed",
      isComplete: true,
      revenueTotalOre: 7315000,
      closedBy: { id: shiftManager.user.id, username: shiftManager.user.username },
    });
    expect(Math.abs(Date.parse(closed.body.closedAt) - Date.now())).toBeLessThan(60_000);

    const row = await dayRow(V8);
    expect(row).toMatchObject({ status: "closed", closedBy: shiftManager.user.id });
    expect(row.closedAt).toBeInstanceOf(Date);
    const entries = await closeEntries(V8);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      userId: shiftManager.user.id,
      entityType: "opening_day",
      entityId: String(row.id),
      field: null,
      oldValue: null,
      newValue: { status: "closed" },
    });

    // Step 4: the evening is read-only for the shift manager (Å-04)
    const refused = [
      await put(V8, "revenues/main_bar", { status: "registered", amountOre: 4500000 }, shiftManager),
      await completeness(V8, shiftManager),
      await close(V8, shiftManager),
    ];
    for (const res of refused) {
      expect(res.status).toBe(403);
      expect(res.body.title).toBe(CLOSED);
    }

    // Step 5: the manager corrects the wardrobe; the evening stays closed
    expect((await put(V8, "revenues/wardrobe", { status: "registered", amountOre: 600000 }, manager)).status).toBe(200);
    expect((await result(V8)).body).toMatchObject({
      status: "closed",
      revenueTotalOre: 7321000,
      fullResultOre: 4046000,
    });
    expect((await dayRow(V8)).status).toBe("closed");
    expect((await completeness(V8, manager)).body).toEqual({ date: V8, canClose: false, missing: [] });
  });

  it("closing an evening that is already closed gives 409 without a list", async () => {
    await registerTheRest(days.d17.id);
    expect((await close("2026-01-17", manager)).status).toBe(200);

    const again = await close("2026-01-17", manager);
    expect(again.status).toBe(409);
    expect(again.body.title).toBe("Aftenen er allerede afsluttet.");
    expect(again.body.missing).toBeUndefined();
    expect(await closeEntries("2026-01-17")).toHaveLength(1);
  });

  it("two simultaneous closings give one 200, one 409 and one history entry", async () => {
    await insertGuestCounts(days.d03.id, { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 }, manager.user.id);
    await insertNightReport(days.d03.id, { moodScore: 4, narrative: "Fuldt hus fra midnat." }, manager.user.id);

    const responses = await Promise.all([close(V8, manager), close(V8, manager)]);

    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await closeEntries(V8)).toHaveLength(1);
  });

  it("an evening without an event gives 409 with no_event", async () => {
    const day = await insertOpeningDay("2026-02-07", { createdBy: manager.user.id });
    await registerEverything(day.id);

    const res = await close("2026-02-07", shiftManager);

    expect(res.status).toBe(409);
    expect(res.body.missing).toEqual([{ code: "no_event", label: "Event: ikke tilføjet", blocksClosing: true }]);
    expect((await dayRow("2026-02-07")).status).toBe("planned");
  });
});

describe("closing quickstart V2", () => {
  it("a source registered as missing with a reason does not block closing", async () => {
    expect(
      (await put(V2, "revenues/wardrobe", { status: "missing", missingReason: "Kassen kunne ikke printe" }, shiftManager))
        .status,
    ).toBe(200);
    expect(
      (await put(V2, "cash-count", { differenceOre: 16500, floatStartOre: 58000, cashTotalOre: 80000 }, shiftManager))
        .status,
    ).toBe(200);
    expect(
      (
        await put(
          V2,
          "night-report",
          { moodScore: 4, narrative: "Rolig start, fyldt efter midnat.", followUpNotes: "Tjek kassen i garderoben." },
          shiftManager,
        )
      ).status,
    ).toBe(200);

    expect((await completeness(V2, shiftManager)).body).toEqual({
      date: V2,
      canClose: true,
      missing: [
        {
          code: "revenue_missing",
          label: "Garderobe: mangler (kassen kunne ikke printe)",
          source: "wardrobe",
          blocksClosing: false,
        },
      ],
    });
    const forManager = (await completeness(V2, manager)).body;
    expect(forManager.canClose).toBe(true);
    expect(forManager.missing.map((m: Json) => [m.code, m.blocksClosing])).toEqual([
      ["revenue_missing", false],
      ["no_staff_expense", false],
    ]);

    const closed = await close(V2, shiftManager);
    expect(closed.status).toBe(200);
    expect(closed.body).toMatchObject({
      date: V2,
      status: "closed",
      revenueTotalOre: 7778200,
      isProvisional: true,
      totalGuests: 675,
      closedBy: { id: shiftManager.user.id },
    });
  });
});

describe("what is missing", () => {
  it("lists every item in a fixed order with the blocking ones first (2026-01-02)", async () => {
    expect((await completeness("2026-01-02", manager)).body).toEqual({
      date: "2026-01-02",
      canClose: false,
      missing: [
        { code: "revenue_not_registered", label: "Entré: ikke registreret", source: "entrance", blocksClosing: true },
        { code: "revenue_not_registered", label: "Indebar: ikke registreret", source: "main_bar", blocksClosing: true },
        { code: "revenue_not_registered", label: "Udebar: ikke registreret", source: "backyard", blocksClosing: true },
        { code: "revenue_not_registered", label: "Garderobe: ikke registreret", source: "wardrobe", blocksClosing: true },
        { code: "guest_counts_incomplete", label: "Gæstetal: ikke registreret", blocksClosing: true },
        { code: "cash_count_incomplete", label: "Kasseopgørelse: ikke registreret", blocksClosing: true },
        { code: "night_report_incomplete", label: "Night report: ikke udfyldt", blocksClosing: true },
        { code: "no_staff_expense", label: "Personaleudgift: ikke registreret", blocksClosing: false },
      ],
    });
  });

  it("names the fields that are missing when a part is only partly filled in (2026-01-17)", async () => {
    const by = manager.user.id;
    await insertGuestCounts(days.d17.id, { paying: 700, regularPlusOne: 30 }, by);
    await insertCashCount(days.d17.id, { differenceOre: 9500 }, by);
    await insertNightReport(days.d17.id, { narrative: "Travl aften med to events." }, by);

    expect((await completeness("2026-01-17", shiftManager)).body.missing).toEqual([
      { code: "guest_counts_incomplete", label: "Gæstetal: mangler gæsteliste og ledsagere", blocksClosing: true },
      {
        code: "cash_count_incomplete",
        label: "Kasseopgørelse: mangler byttepenge ved start og kontant i alt",
        blocksClosing: true,
      },
      { code: "night_report_incomplete", label: "Night report: mangler stemning", blocksClosing: true },
    ]);
  });

  it("only the manager sees missing staff expenses and fixed costs (February)", async () => {
    const day = await insertOpeningDay("2026-02-07", { createdBy: manager.user.id });
    await insertEvent(day.id, { name: "Klubaften", organizerId: days.crewA.id });
    await registerEverything(day.id);

    expect((await completeness("2026-02-07", shiftManager)).body).toEqual({
      date: "2026-02-07",
      canClose: true,
      missing: [],
    });
    expect((await completeness("2026-02-07", manager)).body).toEqual({
      date: "2026-02-07",
      canClose: true,
      missing: [
        { code: "no_staff_expense", label: "Personaleudgift: ikke registreret", blocksClosing: false },
        {
          code: "fixed_costs_not_registered",
          label: "Faste udgifter for februar 2026: ikke registreret",
          blocksClosing: false,
        },
      ],
    });
  });
});

describe("access", () => {
  it("the booker gets 403 and an unknown date 404", async () => {
    expect((await completeness(V8, booker)).status).toBe(403);
    expect((await close(V8, booker)).status).toBe(403);
    expect((await completeness("2026-01-05", manager)).status).toBe(404);
    expect((await close("2026-01-05", manager)).status).toBe(404);
  });

  it("the shift manager gets 403 for an evening after the driftsdato", async () => {
    const date = futureDate(3);
    await insertOpeningDay(date, { createdBy: manager.user.id });

    for (const res of [await completeness(date, shiftManager), await close(date, shiftManager)]) {
      expect(res.status).toBe(403);
      expect(res.body.title).toBe(OUTSIDE_SCOPE);
    }
  });

  it("without login the answer is 401", async () => {
    expect((await call("GET", `/opening-days/${V8}/completeness`)).status).toBe(401);
    expect((await call("POST", `/opening-days/${V8}/close`)).status).toBe(401);
  });
});
