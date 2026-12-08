import { beforeEach, describe, expect, it } from "vitest";
import {
  call,
  futureDate,
  insertDj,
  insertEvent,
  insertGuestCounts,
  insertNightReport,
  insertOpeningDay,
  insertOrganizer,
  insertRevenue,
  loginAs,
  resetDb,
  type Json,
} from "../support/api";

// US5 (T107): key figures for an organizer or a DJ across evenings (US-23, FR-025) and
// evenings side by side (US-24, FR-026, FR-028), with the evenings of January 2026.
// Averages use the evenings where the figure exists; guest averages have one decimal.

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;
let ids: { crewA: number; crewB: number; crewC: number; alfa: number; beta: number };

async function seed() {
  const by = manager.user.id;
  const crewA = await insertOrganizer("Crew A");
  const crewB = await insertOrganizer("Crew B");
  const crewC = await insertOrganizer("Crew C");
  const alfa = await insertDj("DJ Alfa", "local");
  const beta = await insertDj("DJ Beta", "international");

  // Friday without any figures.
  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by });
  await insertEvent(d02.id, { name: "Klubaften", organizerId: crewA.id });

  // Saturday: backyard closed (0 kr.), 451 paying of 500 guests.
  const d03 = await insertOpeningDay("2026-01-03", { createdBy: by });
  await insertEvent(d03.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });
  await insertRevenue(d03.id, "entrance", 2242000, by);
  await insertRevenue(d03.id, "main_bar", 4469000, by);
  await insertRevenue(d03.id, "backyard", 0, by, "closed");
  await insertRevenue(d03.id, "wardrobe", 594000, by);
  await insertGuestCounts(d03.id, { paying: 451, guestList: 30, regularPlusOne: 10, companions: 9 }, by);

  // Saturday: two events with DJ Beta, no guest counts.
  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by });
  await insertEvent(d17.id, { name: "Metalkoncert", type: "early_event", organizerId: crewB.id, djIds: [beta.id] });
  await insertEvent(d17.id, { name: "Klubaften", organizerId: crewB.id, djIds: [beta.id] });
  await insertRevenue(d17.id, "entrance", 2452000, by);
  await insertRevenue(d17.id, "main_bar", 5142525, by);
  await insertRevenue(d17.id, "backyard", 1148500, by);
  await insertRevenue(d17.id, "wardrobe", 582000, by);

  // Saturday in the school holiday.
  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by, specialCondition: "school_holiday" });
  await insertEvent(d24.id, { name: "Klubaften", organizerId: crewB.id });
  await insertRevenue(d24.id, "entrance", 400000, by);
  await insertRevenue(d24.id, "main_bar", 650000, by);
  await insertRevenue(d24.id, "backyard", 0, by, "closed");

  // Friday with guest counts and a night report; the wardrobe is missing.
  const d30 = await insertOpeningDay("2026-01-30", { createdBy: by });
  await insertEvent(d30.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });
  await insertRevenue(d30.id, "entrance", 2605000, by);
  await insertRevenue(d30.id, "main_bar", 4450700, by);
  await insertRevenue(d30.id, "backyard", 722500, by);
  await insertRevenue(d30.id, "wardrobe", null, by);
  await insertGuestCounts(d30.id, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 }, by);
  await insertNightReport(d30.id, { moodScore: 4, narrative: "God stemning." }, by);

  ids = { crewA: crewA.id, crewB: crewB.id, crewC: crewC.id, alfa: alfa.id, beta: beta.id };
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  await seed();
});

const get = (path: string, actor: Actor = booker) => call("GET", path, { cookie: actor.cookie });
const datesOf = (nights: Json[]): string[] => nights.map((n) => n.date);
const JANUARY = "from=2026-01-01&to=2026-01-31";

describe("getOrganizerStats (US-23, FR-025)", () => {
  it("shows the number of evenings, the averages and the evenings newest first", async () => {
    const res = await get(`/organizers/${ids.crewA}/stats`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      organizer: { id: ids.crewA, name: "Crew A" },
      nightCount: 3,
      // (451 + 600) / 2; 2026-01-02 has no guest counts.
      avgPayingGuests: 525.5,
      // (2242000 + 4469000 + 0 + 2605000 + 4450700 + 722500) / 2; 2026-01-02 has no revenue.
      avgDoorAndBarRevenueOre: 7244600,
      basedOnSingleNight: false,
    });
    expect(datesOf(res.body.nights)).toEqual(["2026-01-30", "2026-01-03", "2026-01-02"]);
    expect(res.body.nights[0]).toEqual({
      date: "2026-01-30",
      events: [{ id: expect.any(Number), name: "Klubaften", type: "club_night", organizer: { id: ids.crewA, name: "Crew A" } }],
      specialCondition: null,
      payingGuests: 600,
      entranceOre: 2605000,
      barOre: 5173200,
      nightReportExists: true,
    });
    expect(res.body.nights[2]).toMatchObject({ payingGuests: null, entranceOre: null, barOre: null, nightReportExists: false });
  });

  it("limits the evenings to a period", async () => {
    const res = await get(`/organizers/${ids.crewA}/stats?from=2026-01-03&to=2026-01-31`);
    expect(datesOf(res.body.nights)).toEqual(["2026-01-30", "2026-01-03"]);
    expect(res.body.nightCount).toBe(2);
  });

  it("can leave out evenings with special conditions and says when the figures rest on one evening", async () => {
    const all = await get(`/organizers/${ids.crewB}/stats`);
    expect(all.body).toMatchObject({
      nightCount: 2,
      // (8743025 + 1050000) / 2 = 4896512.5, rounded half up.
      avgDoorAndBarRevenueOre: 4896513,
      avgPayingGuests: null,
      basedOnSingleNight: false,
    });

    const excluded = await get(`/organizers/${ids.crewB}/stats?excludeSpecial=true`);
    expect(excluded.body).toMatchObject({ nightCount: 1, avgDoorAndBarRevenueOre: 8743025, basedOnSingleNight: true });
    expect(datesOf(excluded.body.nights)).toEqual(["2026-01-17"]);
  });

  it("builds on the evenings up to the driftsdato – a planned evening after it is not counted", async () => {
    const by = manager.user.id;
    const today = await insertOpeningDay(futureDate(0), { createdBy: by });
    await insertEvent(today.id, { name: "Aftenens klubaften", organizerId: ids.crewC, djIds: [ids.beta] });
    const tomorrow = await insertOpeningDay(futureDate(1), { createdBy: by });
    await insertEvent(tomorrow.id, { name: "Planlagt klubaften", organizerId: ids.crewC, djIds: [ids.beta] });

    const organizer = await get(`/organizers/${ids.crewC}/stats`);
    expect(organizer.body).toMatchObject({ nightCount: 1, basedOnSingleNight: true });
    expect(datesOf(organizer.body.nights)).toEqual([futureDate(0)]);

    // DJ Beta: 2026-01-17 and today, but not tomorrow.
    const dj = await get(`/djs/${ids.beta}/stats`);
    expect(datesOf(dj.body.nights)).toEqual([futureDate(0), "2026-01-17"]);
    expect(dj.body).toMatchObject({ nightCount: 2, basedOnSingleNight: false, avgDoorAndBarRevenueOre: 8743025 });

    // A period that reaches past the driftsdato does not bring the planned evening back.
    const period = await get(`/organizers/${ids.crewC}/stats?from=2026-01-01&to=${futureDate(30)}`);
    expect(period.body.nightCount).toBe(1);
  });

  it("gives empty figures for an organizer without evenings and 404 for an unknown one", async () => {
    const empty = await get(`/organizers/${ids.crewC}/stats`);
    expect(empty.body).toMatchObject({
      nightCount: 0,
      avgPayingGuests: null,
      avgDoorAndBarRevenueOre: null,
      basedOnSingleNight: false,
      nights: [],
    });
    expect((await get("/organizers/9999/stats")).status).toBe(404);
  });
});

describe("getDjStats (US-23, FR-025)", () => {
  it("counts an evening once although the DJ plays in two events, and says it rests on one evening", async () => {
    const res = await get(`/djs/${ids.beta}/stats`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      dj: { id: ids.beta, name: "DJ Beta", origin: "international" },
      nightCount: 1,
      avgPayingGuests: null,
      avgDoorAndBarRevenueOre: 8743025,
      basedOnSingleNight: true,
    });
    expect(res.body.nights).toHaveLength(1);
    expect(res.body.nights[0].events).toHaveLength(2);
  });

  it("averages over the DJ's evenings", async () => {
    const res = await get(`/djs/${ids.alfa}/stats`);
    expect(res.body).toMatchObject({ nightCount: 2, avgPayingGuests: 525.5, avgDoorAndBarRevenueOre: 7244600 });
    expect(datesOf(res.body.nights)).toEqual(["2026-01-30", "2026-01-03"]);
  });

  it("gives 404 for an unknown DJ", async () => {
    expect((await get("/djs/9999/stats")).status).toBe(404);
  });
});

describe("compareNights (US-24, FR-026, FR-028)", () => {
  it("shows the Saturdays of January side by side, oldest first", async () => {
    const res = await get(`/reports/compare?${JANUARY}&weekday=6`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      from: "2026-01-01",
      to: "2026-01-31",
      weekday: 6,
      organizerId: null,
      excludeSpecial: false,
    });
    expect(datesOf(res.body.nights)).toEqual(["2026-01-03", "2026-01-17", "2026-01-24"]);
    expect(res.body.nights[0]).toEqual({
      date: "2026-01-03",
      weekday: 6,
      events: [{ id: expect.any(Number), name: "Klubaften", type: "club_night", organizer: { id: ids.crewA, name: "Crew A" } }],
      specialCondition: null,
      payingGuests: 451,
      totalGuests: 500,
      entranceOre: 2242000,
      barOre: 4469000,
      // 4469000 / 451 = 9909.09…, and 4469000 / 500
      barPerPayingGuestOre: 9909,
      barPerGuestOre: 8938,
    });
  });

  it("gives null ratios when the guest counts are missing", async () => {
    const res = await get(`/reports/compare?${JANUARY}&weekday=6`);
    const d17 = res.body.nights[1];
    expect(d17).toMatchObject({
      payingGuests: null,
      totalGuests: null,
      entranceOre: 2452000,
      barOre: 6291025,
      barPerPayingGuestOre: null,
      barPerGuestOre: null,
    });
    expect(res.body.nights[2].specialCondition).toBe("school_holiday");
  });

  it("can leave out evenings with special conditions", async () => {
    const res = await get(`/reports/compare?${JANUARY}&weekday=6&excludeSpecial=true`);
    expect(res.body.excludeSpecial).toBe(true);
    expect(datesOf(res.body.nights)).toEqual(["2026-01-03", "2026-01-17"]);
  });

  it("compares per organizer, with or without a weekday", async () => {
    const perOrganizer = await get(`/reports/compare?${JANUARY}&organizerId=${ids.crewB}`);
    expect(perOrganizer.body).toMatchObject({ weekday: null, organizerId: ids.crewB });
    expect(datesOf(perOrganizer.body.nights)).toEqual(["2026-01-17", "2026-01-24"]);

    const excluded = await get(`/reports/compare?${JANUARY}&organizerId=${ids.crewB}&excludeSpecial=true`);
    expect(datesOf(excluded.body.nights)).toEqual(["2026-01-17"]);

    const fridays = await get(`/reports/compare?${JANUARY}&organizerId=${ids.crewA}&weekday=5`);
    expect(datesOf(fridays.body.nights)).toEqual(["2026-01-02", "2026-01-30"]);
    expect(fridays.body.nights[1]).toMatchObject({ barOre: 5173200, barPerPayingGuestOre: 8622, barPerGuestOre: 7664 });
  });

  it("validates the period and requires a weekday or an organizer", async () => {
    for (const query of [
      JANUARY,
      "from=2026-01-31&to=2026-01-01&weekday=6",
      "from=2026-01-01&weekday=6",
      "from=2025-01-01&to=2026-01-31&weekday=6",
      `${JANUARY}&weekday=9`,
    ]) {
      const res = await get(`/reports/compare?${query}`);
      expect(res.status, query).toBe(422);
    }
  });
});

describe("access (contracts/README.md)", () => {
  it("lets the manager and the booker see stats and comparisons, but not the shift manager", async () => {
    for (const path of [`/organizers/${ids.crewA}/stats`, `/djs/${ids.alfa}/stats`, `/reports/compare?${JANUARY}&weekday=6`]) {
      expect((await get(path, manager)).status, path).toBe(200);
      expect((await get(path, booker)).status, path).toBe(200);
      expect((await get(path, shiftManager)).status, path).toBe(403);
    }
  });
});
