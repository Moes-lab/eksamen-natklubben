import { beforeEach, describe, expect, it } from "vitest";
import { isoWeekday } from "@/lib/driftsdato";
import {
  call,
  futureDate,
  insertDj,
  insertEvent,
  insertExpense,
  insertGuestCounts,
  insertOpeningDay,
  insertOrganizer,
  insertRevenue,
  loginAs,
  pastDate,
  resetDb,
  type Json,
} from "../support/api";

// US7 (T126): the manager compares a weekday before and after a change (US-04, FR-027) and sees
// earlier comparable evenings as a basis for staffing (US-12, FR-029), with or without the
// evenings with special conditions (FR-028). The evenings of January 2026 as in quickstart V10:
// after the corrections in V8, with the staff expenses from V5 and V6.

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;
let ids: { crewA: number; crewB: number };
let days: { d02: number; d03: number; d17: number; d24: number; d30: number };

async function seed() {
  const by = manager.user.id;
  const crewA = await insertOrganizer("Crew A");
  const crewB = await insertOrganizer("Crew B");
  const alfa = await insertDj("DJ Alfa", "local");
  const beta = await insertDj("DJ Beta", "international");

  // Friday without figures, marked as school holiday (V10 step 4).
  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by, specialCondition: "school_holiday" });
  await insertEvent(d02.id, { name: "Klubaften", organizerId: crewA.id });

  // Saturday, closed in V8: entrance price 60,00, the backyard closed, 520 paying of 583 guests.
  // Staff 12.000,00 (V5); the DJ fee and the hotel are artist expenses, not staff costs.
  const d03 = await insertOpeningDay("2026-01-03", { createdBy: by, status: "closed", entrancePriceOre: 6000 });
  await insertEvent(d03.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });
  await insertRevenue(d03.id, "entrance", 2252000, by);
  await insertRevenue(d03.id, "main_bar", 4469000, by);
  await insertRevenue(d03.id, "backyard", 0, by, "closed");
  await insertRevenue(d03.id, "wardrobe", 600000, by);
  await insertGuestCounts(d03.id, { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 }, by);
  await insertExpense(d03.id, { categoryName: "Personale", amountOre: 1200000, userId: by });
  await insertExpense(d03.id, { categoryName: "DJ-honorar", amountOre: 800000, userId: by });
  await insertExpense(d03.id, { categoryName: "Hotel", amountOre: 75000, userId: by });

  // Saturday with two events after the price went up to 80,00; no guest counts, no staff yet.
  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by, entrancePriceOre: 8000 });
  await insertEvent(d17.id, { name: "Metalkoncert", type: "early_event", organizerId: crewB.id, djIds: [beta.id] });
  await insertEvent(d17.id, { name: "Klubaften", organizerId: crewB.id, djIds: [beta.id] });
  await insertRevenue(d17.id, "entrance", 2452000, by);
  await insertRevenue(d17.id, "main_bar", 5142525, by);
  await insertRevenue(d17.id, "backyard", 1148500, by);
  await insertRevenue(d17.id, "wardrobe", 582000, by);

  // The loss day from V6: revenue 11.200,00 and staff 9.000,00.
  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by, entrancePriceOre: 8000 });
  await insertEvent(d24.id, { name: "Klubaften", organizerId: crewB.id });
  await insertRevenue(d24.id, "entrance", 400000, by);
  await insertRevenue(d24.id, "main_bar", 650000, by);
  await insertRevenue(d24.id, "backyard", 0, by, "closed");
  await insertRevenue(d24.id, "wardrobe", 70000, by);
  await insertExpense(d24.id, { categoryName: "Personale", amountOre: 900000, userId: by });

  // Friday with guest counts; the wardrobe is missing.
  const d30 = await insertOpeningDay("2026-01-30", { createdBy: by, entrancePriceOre: 8000 });
  await insertEvent(d30.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });
  await insertRevenue(d30.id, "entrance", 2605000, by);
  await insertRevenue(d30.id, "main_bar", 4450700, by);
  await insertRevenue(d30.id, "backyard", 722500, by);
  await insertRevenue(d30.id, "wardrobe", null, by);
  await insertGuestCounts(d30.id, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 }, by);
  await insertExpense(d30.id, { categoryName: "Personale", amountOre: 1000000, userId: by });

  ids = { crewA: crewA.id, crewB: crewB.id };
  days = { d02: d02.id, d03: d03.id, d17: d17.id, d24: d24.id, d30: d30.id };
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  await seed();
});

const get = (path: string, actor: Actor = manager) => call("GET", path, { cookie: actor.cookie });
const patch = (date: string, body: unknown, actor: Actor = manager) =>
  call("PATCH", `/opening-days/${date}`, { cookie: actor.cookie, body });
const datesOf = (nights: Json[]): string[] => nights.map((n) => n.date);

const JANUARY = "from=2026-01-01&to=2026-01-31";
/** Quickstart V10 step 6: before 1–10 January, after 11–31 January. */
const PERIODS = "beforeFrom=2026-01-01&beforeTo=2026-01-10&afterFrom=2026-01-11&afterTo=2026-01-31";
const SATURDAYS = `weekday=6&${PERIODS}`;
const FRIDAYS = `weekday=5&${PERIODS}`;

describe("compareBeforeAfter (US-04, FR-027)", () => {
  it("compares Saturdays before and after with the averages and the entrance price that applied (V10 step 6)", async () => {
    const res = await get(`/reports/before-after?${SATURDAYS}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      weekday: 6,
      excludeSpecial: false,
      before: {
        from: "2026-01-01",
        to: "2026-01-10",
        nightCount: 1,
        avgPayingGuests: 520,
        avgTotalGuests: 583,
        // 22.520,00 + 44.690,00 + 0,00 (the backyard was closed)
        avgDoorAndBarRevenueOre: 6721000,
        entrancePricesOre: [6000],
      },
      after: {
        from: "2026-01-11",
        to: "2026-01-31",
        nightCount: 2,
        avgPayingGuests: null,
        avgTotalGuests: null,
        // (87.430,25 + 10.500,00) / 2 = 48.965,125 kr., rounded half up
        avgDoorAndBarRevenueOre: 4896513,
        entrancePricesOre: [8000],
      },
    });
  });

  it("averages the guest counts over the evenings that have them, with one decimal", async () => {
    await insertGuestCounts(days.d17, { paying: 451, guestList: 30, regularPlusOne: 10, companions: 9 }, manager.user.id);
    const one = await get(`/reports/before-after?${SATURDAYS}`);
    expect(one.body.after).toMatchObject({ nightCount: 2, avgPayingGuests: 451, avgTotalGuests: 500 });

    await insertGuestCounts(
      days.d24,
      { paying: 120, guestList: 10, regularPlusOne: 5, companions: null },
      manager.user.id,
    );
    const two = await get(`/reports/before-after?${SATURDAYS}`);
    // (451 + 120) / 2; the total is missing for 2026-01-24, because a category is missing.
    expect(two.body.after).toMatchObject({ avgPayingGuests: 285.5, avgTotalGuests: 500 });
  });

  it("can leave out evenings with special conditions (FR-028)", async () => {
    // The booker marks 2026-01-24, which then distorts the comparison.
    expect((await patch("2026-01-24", { specialCondition: "other", specialConditionNote: "Snestorm" }, booker)).status).toBe(
      200,
    );
    expect((await get(`/reports/before-after?${SATURDAYS}`)).body.after.nightCount).toBe(2);

    const res = await get(`/reports/before-after?${SATURDAYS}&excludeSpecial=true`);
    expect(res.body.excludeSpecial).toBe(true);
    expect(res.body.before).toMatchObject({ nightCount: 1, avgDoorAndBarRevenueOre: 6721000 });
    expect(res.body.after).toMatchObject({ nightCount: 1, avgDoorAndBarRevenueOre: 8743025, entrancePricesOre: [8000] });

    // The only Friday before is the school holiday, so nothing is left of that period.
    const fridays = await get(`/reports/before-after?${FRIDAYS}&excludeSpecial=true`);
    expect(fridays.body.before).toEqual({
      from: "2026-01-01",
      to: "2026-01-10",
      nightCount: 0,
      avgPayingGuests: null,
      avgTotalGuests: null,
      avgDoorAndBarRevenueOre: null,
      entrancePricesOre: [],
    });
    expect(fridays.body.after).toMatchObject({
      nightCount: 1,
      avgPayingGuests: 600,
      avgTotalGuests: 675,
      avgDoorAndBarRevenueOre: 7778200,
    });
  });

  it("lists each entrance price once, in date order, and leaves out evenings without one", async () => {
    expect((await patch("2026-01-24", { entrancePriceOre: 7000 })).status).toBe(200);
    expect((await get(`/reports/before-after?${SATURDAYS}`)).body.after.entrancePricesOre).toEqual([8000, 7000]);

    expect((await patch("2026-01-17", { entrancePriceOre: null })).status).toBe(200);
    expect((await get(`/reports/before-after?${SATURDAYS}`)).body.after.entrancePricesOre).toEqual([7000]);
  });

  it("counts only evenings up to the driftsdato – a planned evening after it has no figures yet", async () => {
    const weekday = isoWeekday(futureDate(7));
    const earlier = await insertOpeningDay(pastDate(7), { createdBy: manager.user.id });
    await insertRevenue(earlier.id, "entrance", 100000, manager.user.id);
    await insertOpeningDay(futureDate(7), { createdBy: manager.user.id });

    const res = await get(
      `/reports/before-after?weekday=${weekday}&beforeFrom=${pastDate(60)}&beforeTo=${pastDate(30)}` +
        `&afterFrom=${pastDate(14)}&afterTo=${futureDate(14)}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.after).toMatchObject({ nightCount: 1 });
  });

  it("validates the weekday and the two periods", async () => {
    const cases: [query: string, path: string][] = [
      [PERIODS, "weekday"],
      [`weekday=9&${PERIODS}`, "weekday"],
      ["weekday=6&beforeFrom=2026-01-01&beforeTo=2026-01-10&afterFrom=2026-01-11", "afterTo"],
      ["weekday=6&beforeFrom=2026-01-10&beforeTo=2026-01-01&afterFrom=2026-01-11&afterTo=2026-01-31", "beforeTo"],
      ["weekday=6&beforeFrom=2026-01-01&beforeTo=2026-01-10&afterFrom=2026-01-31&afterTo=2026-01-11", "afterTo"],
      // The period after the change must begin after the period before it.
      ["weekday=6&beforeFrom=2026-01-01&beforeTo=2026-01-10&afterFrom=2026-01-10&afterTo=2026-01-31", "afterFrom"],
      // At most 366 days per period.
      ["weekday=6&beforeFrom=2024-01-01&beforeTo=2025-01-31&afterFrom=2026-01-11&afterTo=2026-01-31", "beforeTo"],
      [`${SATURDAYS}&excludeSpecial=ja`, "excludeSpecial"],
    ];
    for (const [query, path] of cases) {
      const res = await get(`/reports/before-after?${query}`);
      expect(res.status, query).toBe(422);
      expect(res.body.errors.map((e: Json) => e.path), query).toContain(path);
    }
  });
});

describe("getStaffingReport (US-12, FR-029)", () => {
  it("shows the Saturdays of January with guests, bar sales, staff expense and its share (V10 step 7)", async () => {
    const res = await get(`/reports/staffing?${JANUARY}&weekday=6`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      from: "2026-01-01",
      to: "2026-01-31",
      weekday: 6,
      organizerId: null,
      excludeSpecial: false,
    });
    expect(datesOf(res.body.nights)).toEqual(["2026-01-03", "2026-01-17", "2026-01-24"]);
    expect(res.body.nights[2]).toEqual({
      date: "2026-01-24",
      weekday: 6,
      events: [{ id: expect.any(Number), name: "Klubaften", type: "club_night", organizer: { id: ids.crewB, name: "Crew B" } }],
      specialCondition: null,
      totalGuests: null,
      barSalesOre: 650000,
      revenueTotalOre: 1120000,
      staffCostOre: 900000,
      // 9.000,00 / 11.200,00 = 0,80357… = 80,4 %
      staffCostShare: 0.804,
    });
    // Only the staff group counts: 12.000,00 / 73.210,00, not the DJ fee or the hotel.
    expect(res.body.nights[0]).toMatchObject({
      totalGuests: 583,
      barSalesOre: 4469000,
      revenueTotalOre: 7321000,
      staffCostOre: 1200000,
      staffCostShare: 0.164,
    });
    // No staff expense registered yet: 0 kr. (data-model.md, Personaleudgift is never missing).
    expect(res.body.nights[1]).toMatchObject({
      totalGuests: null,
      barSalesOre: 6291025,
      revenueTotalOre: 9325025,
      staffCostOre: 0,
      staffCostShare: 0,
    });
  });

  it("has no share when the revenue is missing or 0, and uses the revenue so far when a source is missing", async () => {
    const by = manager.user.id;
    await insertExpense(days.d02, { categoryName: "Personale", amountOre: 50000, userId: by });
    const allClosed = await insertOpeningDay("2026-01-09", { createdBy: by });
    for (const source of ["entrance", "main_bar", "backyard", "wardrobe"] as const) {
      await insertRevenue(allClosed.id, source, 0, by, "closed");
    }
    await insertExpense(allClosed.id, { categoryName: "Personale", amountOre: 30000, userId: by });

    const res = await get(`/reports/staffing?${JANUARY}&weekday=5`);

    expect(res.body.nights.map((n: Json) => [n.date, n.revenueTotalOre, n.staffCostOre, n.staffCostShare])).toEqual([
      ["2026-01-02", null, 50000, null],
      ["2026-01-09", 0, 30000, null],
      // The wardrobe is missing: 10.000,00 / 77.782,00, the revenue registered so far.
      ["2026-01-30", 7778200, 1000000, 0.129],
    ]);
  });

  it("works per organizer, with or without a weekday, and can leave out special conditions (FR-028)", async () => {
    const crewB = await get(`/reports/staffing?${JANUARY}&organizerId=${ids.crewB}`);
    expect(crewB.body).toMatchObject({ weekday: null, organizerId: ids.crewB });
    expect(datesOf(crewB.body.nights)).toEqual(["2026-01-17", "2026-01-24"]);

    const fridays = await get(`/reports/staffing?${JANUARY}&organizerId=${ids.crewA}&weekday=5`);
    expect(datesOf(fridays.body.nights)).toEqual(["2026-01-02", "2026-01-30"]);
    // The marking is shown with the evening (FR-006).
    expect(fridays.body.nights.map((n: Json) => n.specialCondition)).toEqual(["school_holiday", null]);

    const without = await get(`/reports/staffing?${JANUARY}&weekday=5&excludeSpecial=true`);
    expect(without.body.excludeSpecial).toBe(true);
    expect(datesOf(without.body.nights)).toEqual(["2026-01-30"]);
  });

  it("builds on earlier evenings – a planned evening after the driftsdato is not listed", async () => {
    const weekday = isoWeekday(futureDate(7));
    await insertOpeningDay(pastDate(7), { createdBy: manager.user.id });
    await insertOpeningDay(futureDate(7), { createdBy: manager.user.id });

    const res = await get(`/reports/staffing?from=${pastDate(14)}&to=${futureDate(14)}&weekday=${weekday}`);

    expect(datesOf(res.body.nights)).toEqual([pastDate(7)]);
  });

  it("validates like the comparison", async () => {
    for (const query of [
      JANUARY,
      "from=2026-01-31&to=2026-01-01&weekday=6",
      "from=2026-01-01&weekday=6",
      "from=2025-01-01&to=2026-01-31&weekday=6",
      `${JANUARY}&weekday=0`,
      `${JANUARY}&organizerId=9999`,
    ]) {
      expect((await get(`/reports/staffing?${query}`)).status, query).toBe(422);
    }
  });
});

describe("access (contracts/README.md)", () => {
  it("only the manager sees the before/after comparison and the staffing basis", async () => {
    for (const path of [`/reports/before-after?${SATURDAYS}`, `/reports/staffing?${JANUARY}&weekday=6`]) {
      expect((await get(path, manager)).status, path).toBe(200);
      expect((await get(path, booker)).status, path).toBe(403);
      expect((await get(path, shiftManager)).status, path).toBe(403);
    }
  });
});
