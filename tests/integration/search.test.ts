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

// US5 (T106): searching opening days and night reports (US-21, FR-023, SC-011) with the
// evenings of January 2026 from quickstart.md. 2026-01-03, -17 and -24 are Saturdays;
// 2026-01-02 and -30 are Fridays.

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;
let ids: { crewA: number; crewB: number; crewC: number; alfa: number; beta: number };
let future: string;

async function seed() {
  const by = manager.user.id;
  const crewA = await insertOrganizer("Crew A");
  const crewB = await insertOrganizer("Crew B");
  const crewC = await insertOrganizer("Crew C");
  const alfa = await insertDj("DJ Alfa", "local");
  const beta = await insertDj("DJ Beta", "international");

  // Closed: outside the shift manager's scope.
  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by, status: "closed" });
  await insertEvent(d02.id, { name: "Klubaften", organizerId: crewA.id });

  const d03 = await insertOpeningDay("2026-01-03", { createdBy: by });
  await insertEvent(d03.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });

  // Two events with the same DJ: the evening is still found once.
  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by });
  await insertEvent(d17.id, { name: "Metalkoncert", type: "early_event", organizerId: crewB.id, djIds: [beta.id] });
  await insertEvent(d17.id, { name: "Klubaften", organizerId: crewB.id, djIds: [beta.id] });

  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by, specialCondition: "school_holiday" });
  await insertEvent(d24.id, { name: "Klubaften", organizerId: crewB.id });

  // The evening with a saved night report and guest counts (US2 scenario 9).
  const d30 = await insertOpeningDay("2026-01-30", { createdBy: by });
  await insertEvent(d30.id, { name: "Klubaften", organizerId: crewA.id, djIds: [alfa.id] });
  await insertRevenue(d30.id, "entrance", 2605000, by);
  await insertGuestCounts(d30.id, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 }, by);
  await insertNightReport(d30.id, { moodScore: 4, narrative: "God stemning hele natten.", problems: null }, by);

  // A planned evening after the driftsdato: outside the shift manager's scope too.
  future = futureDate(10);
  const later = await insertOpeningDay(future, { createdBy: by });
  await insertEvent(later.id, { name: "Fremtidig klubaften", organizerId: crewA.id });

  ids = { crewA: crewA.id, crewB: crewB.id, crewC: crewC.id, alfa: alfa.id, beta: beta.id };
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  await seed();
});

const search = (query: string, actor: Actor = booker) =>
  call("GET", `/opening-days?${query}`, { cookie: actor.cookie });
const datesOf = (body: Json): string[] => body.items.map((d: Json) => d.date);
const JANUARY = "from=2026-01-01&to=2026-01-31";

describe("searchOpeningDays with the US5 filters", () => {
  it("finds all evenings with an organizer in one search, newest first (SC-011)", async () => {
    const res = await search(`organizerId=${ids.crewA}`);

    expect(res.status).toBe(200);
    expect(datesOf(res.body)).toEqual([future, "2026-01-30", "2026-01-03", "2026-01-02"]);
    expect(res.body.total).toBe(4);
  });

  it("returns events, guest counts and whether the night report exists", async () => {
    const res = await search(`organizerId=${ids.crewA}&${JANUARY}`);
    const d30 = res.body.items.find((d: Json) => d.date === "2026-01-30");
    const d03 = res.body.items.find((d: Json) => d.date === "2026-01-03");

    expect(d30).toMatchObject({
      weekday: 5,
      payingGuests: 600,
      totalGuests: 675,
      nightReportExists: true,
      events: [
        {
          name: "Klubaften",
          type: "club_night",
          organizer: { id: ids.crewA, name: "Crew A" },
          djs: [{ id: ids.alfa, name: "DJ Alfa", origin: "local" }],
        },
      ],
    });
    expect(d03).toMatchObject({ payingGuests: null, totalGuests: null, nightReportExists: false });
  });

  it("filters on DJ and finds an evening once, even with the DJ in two events", async () => {
    const res = await search(`djId=${ids.beta}`);
    expect(datesOf(res.body)).toEqual(["2026-01-17"]);
    expect(res.body.items[0].events).toHaveLength(2);
  });

  it("filters on event type and on part of the event name regardless of case", async () => {
    expect(datesOf((await search("eventType=early_event")).body)).toEqual(["2026-01-17"]);
    expect(datesOf((await search("q=METAL")).body)).toEqual(["2026-01-17"]);
    expect(datesOf((await search("q=klubaften&from=2026-01-17&to=2026-01-24")).body)).toEqual([
      "2026-01-24",
      "2026-01-17",
    ]);
  });

  it("filters on weekday and leaves out evenings with special conditions on request", async () => {
    const saturdays = `weekday=6&${JANUARY}`;
    expect(datesOf((await search(saturdays)).body)).toEqual(["2026-01-24", "2026-01-17", "2026-01-03"]);
    expect(datesOf((await search(`${saturdays}&excludeSpecial=true`)).body)).toEqual(["2026-01-17", "2026-01-03"]);
    expect(datesOf((await search(`${saturdays}&excludeSpecial=false`)).body)).toHaveLength(3);
  });

  it("combines the filters", async () => {
    const res = await search(`organizerId=${ids.crewB}&weekday=6&excludeSpecial=true&${JANUARY}`);
    expect(datesOf(res.body)).toEqual(["2026-01-17"]);
  });

  it("gives an empty list when nothing matches", async () => {
    const res = await search(`organizerId=${ids.crewC}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], total: 0 });
  });

  it("lets the booker see all evenings, and the shift manager only the scope", async () => {
    const all = await search(`organizerId=${ids.crewA}`, booker);
    const scoped = await search(`organizerId=${ids.crewA}`, shiftManager);

    expect(datesOf(all.body)).toHaveLength(4);
    // Not the closed evening and not the one after the driftsdato.
    expect(datesOf(scoped.body)).toEqual(["2026-01-30", "2026-01-03"]);
  });

  it("validates the filters", async () => {
    for (const query of ["weekday=8", "weekday=0", "djId=abc", "organizerId=0", "eventType=disco", "q=", "excludeSpecial=ja"]) {
      const res = await search(query);
      expect(res.status, query).toBe(422);
    }
  });

  it("refuses a period that ends before it starts instead of finding nothing", async () => {
    const res = await search("from=2026-01-31&to=2026-01-01");
    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual([expect.objectContaining({ path: "to" })]);
  });

  it("finds the evenings of a single date when from and to are the same day", async () => {
    const res = await search("from=2026-01-30&to=2026-01-30");
    expect(datesOf(res.body)).toEqual(["2026-01-30"]);
    expect(res.body.items[0].nightReportExists).toBe(true);
  });
});
