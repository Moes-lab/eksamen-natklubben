import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays, isoWeekday, monthOf } from "@/lib/driftsdato";
import {
  auditLog,
  call,
  futureDate,
  getDb,
  insertCashCount,
  insertDj,
  insertEvent,
  insertExpense,
  insertGuestCounts,
  insertNightReport,
  insertOpeningDay,
  insertOrganizer,
  insertRevenue,
  loginAs,
  pastDate,
  resetDb,
  type Json,
} from "../support/api";

// US7 (T125): the booker plans upcoming evenings with the organizers and DJs that already exist
// (US-19, FR-005) and marks evenings with special conditions, which show in lists and can be left
// out of them (US-25, FR-006, FR-028). A planned evening without registrations can be deleted
// (data-model.md, Tilstande → Åbningsdag). Quickstart V10 steps 1–5.

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;
let ids: { crewA: number; crewB: number; alfa: number };

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  const crewA = await insertOrganizer("Crew A");
  const crewB = await insertOrganizer("Crew B");
  const alfa = await insertDj("DJ Alfa", "local");
  ids = { crewA: crewA.id, crewB: crewB.id, alfa: alfa.id };
});

const send = (actor: Actor, method: string, path: string, body?: unknown) =>
  call(method, path, { cookie: actor.cookie, body });
const datesOf = (items: Json[]): string[] => items.map((d) => d.date);
/** 2027-01-08 → 08.01.2027 (as the history names an evening) */
const shown = (iso: string) => iso.split("-").reverse().join(".");

/** The first date with the ISO weekday at least `days` days after the driftsdato. */
function upcoming(weekday: number, days = 14): string {
  let date = futureDate(days);
  while (isoWeekday(date) !== weekday) date = addDays(date, 1);
  return date;
}

function historyOf(date: string) {
  return getDb().select().from(auditLog).where(eq(auditLog.openingDayDate, date)).orderBy(asc(auditLog.id));
}

describe("planning an upcoming evening (US-19, FR-005)", () => {
  it("the booker creates it with the existing organizer and lineup, and the age limit is suggested (V10 step 1)", async () => {
    const friday = upcoming(5);
    const res = await send(booker, "POST", "/opening-days", {
      date: friday,
      entrancePriceOre: 8000,
      events: [{ name: "Klubaften", type: "club_night", organizerId: ids.crewA, djIds: [ids.alfa] }],
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      date: friday,
      weekday: 5,
      status: "planned",
      // Friday and Saturday: 21 (data-model.md, opening_days.age_limit)
      ageLimit: 21,
      entrancePriceOre: 8000,
      specialCondition: null,
      createdBy: { id: booker.user.id },
      events: [
        {
          name: "Klubaften",
          type: "club_night",
          organizer: { id: ids.crewA, name: "Crew A" },
          djs: [{ id: ids.alfa, name: "DJ Alfa", origin: "local" }],
        },
      ],
    });

    // The organizer and the DJ were chosen, not created again, so the names are spelled the same.
    expect((await send(booker, "GET", "/organizers")).body.map((o: Json) => o.name)).toEqual(["Crew A", "Crew B"]);
    expect((await send(booker, "GET", "/djs")).body.map((d: Json) => d.name)).toEqual(["DJ Alfa"]);

    // The evening is in the booker's list with its lineup.
    const list = await send(booker, "GET", `/opening-days?from=${friday}&to=${friday}`);
    expect(datesOf(list.body.items)).toEqual([friday]);
    expect(list.body.items[0].events).toMatchObject([
      { name: "Klubaften", organizer: { name: "Crew A" }, djs: [{ name: "DJ Alfa" }] },
    ]);
  });

  it("the shift manager can neither see nor register on it before the date is reached (V10 step 2)", async () => {
    const friday = upcoming(5);
    await insertOpeningDay(friday, { createdBy: booker.user.id });
    await insertOpeningDay(futureDate(0), { createdBy: booker.user.id });

    for (const [method, path, body] of [
      ["GET", `/opening-days/${friday}`, undefined],
      ["PUT", `/opening-days/${friday}/revenues/entrance`, { status: "registered", amountOre: 100000 }],
      ["PATCH", `/opening-days/${friday}`, { entrancePriceOre: 9000 }],
      ["POST", `/opening-days/${friday}/events`, { name: "Early event" }],
    ] as const) {
      const res = await send(shiftManager, method, path, body);
      expect(res.status, `${method} ${path}`).toBe(403);
    }
    // It is not in the shift manager's list either …
    const list = await send(shiftManager, "GET", `/opening-days?from=${futureDate(0)}&to=${friday}`);
    expect(datesOf(list.body.items)).toEqual([futureDate(0)]);
    // … but the evening of the driftsdato is the shift manager's to register.
    expect((await send(shiftManager, "GET", `/opening-days/${futureDate(0)}`)).status).toBe(200);
  });

  it("when the evening comes, its event, organizer and lineup are filled in for the night report (V10 step 3)", async () => {
    const created = await send(booker, "POST", "/opening-days", {
      date: "2026-01-24",
      events: [{ name: "Klubaften", organizerId: ids.crewB, djIds: [ids.alfa] }],
    });
    expect(created.status).toBe(201);

    const res = await send(shiftManager, "GET", "/opening-days/2026-01-24");

    expect(res.status).toBe(200);
    expect(res.body.events).toMatchObject([
      {
        name: "Klubaften",
        type: "club_night",
        organizer: { id: ids.crewB, name: "Crew B" },
        djs: [{ id: ids.alfa, name: "DJ Alfa", origin: "local" }],
      },
    ]);
  });
});

describe("special conditions (US-25, FR-006, FR-028)", () => {
  /** Fridays 2026-01-02 (no figures) and 2026-01-30, and Saturday 2026-01-03, which is closed. */
  async function seedJanuary() {
    const by = manager.user.id;
    const d02 = await insertOpeningDay("2026-01-02", { createdBy: by });
    await insertEvent(d02.id, { name: "Klubaften", organizerId: ids.crewA });
    const d03 = await insertOpeningDay("2026-01-03", { createdBy: by, status: "closed" });
    await insertEvent(d03.id, { name: "Klubaften", organizerId: ids.crewA, djIds: [ids.alfa] });
    const d30 = await insertOpeningDay("2026-01-30", { createdBy: by });
    await insertEvent(d30.id, { name: "Klubaften", organizerId: ids.crewA, djIds: [ids.alfa] });
    await insertRevenue(d30.id, "entrance", 2605000, by);
  }

  it("the booker marks an evening – also a closed one – and the marking shows in the search (V10 step 4)", async () => {
    await seedJanuary();

    const marked = await send(booker, "PATCH", "/opening-days/2026-01-02", { specialCondition: "school_holiday" });
    expect(marked.status).toBe(200);
    expect(marked.body).toMatchObject({ specialCondition: "school_holiday", specialConditionNote: null });

    // The booker may still mark a closed evening, but change nothing else on it (Å-04).
    const closed = await send(booker, "PATCH", "/opening-days/2026-01-03", {
      specialCondition: "public_holiday",
      specialConditionNote: "Helligtrekonger",
    });
    expect(closed.status).toBe(200);
    expect((await send(booker, "PATCH", "/opening-days/2026-01-03", { ageLimit: 18 })).status).toBe(403);

    const search = await send(booker, "GET", "/opening-days?from=2026-01-01&to=2026-01-31");
    expect(search.body.items.map((d: Json) => [d.date, d.specialCondition, d.specialConditionNote])).toEqual([
      ["2026-01-30", null, null],
      ["2026-01-03", "public_holiday", "Helligtrekonger"],
      ["2026-01-02", "school_holiday", null],
    ]);
    const without = await send(booker, "GET", "/opening-days?from=2026-01-01&to=2026-01-31&excludeSpecial=true");
    expect(datesOf(without.body.items)).toEqual(["2026-01-30"]);
  });

  it("shows the marking in the period report and the comparison, which can leave it out (V10 step 5)", async () => {
    await seedJanuary();
    expect(
      (await send(booker, "PATCH", "/opening-days/2026-01-02", { specialCondition: "school_holiday" })).status,
    ).toBe(200);

    const report = await send(manager, "GET", "/reports/period?from=2026-01-01&to=2026-01-31");
    expect(report.body.days.map((d: Json) => [d.date, d.specialCondition])).toEqual([
      ["2026-01-02", "school_holiday"],
      ["2026-01-03", null],
      ["2026-01-30", null],
    ]);
    const reportWithout = await send(manager, "GET", "/reports/period?from=2026-01-01&to=2026-01-31&excludeSpecial=true");
    expect(datesOf(reportWithout.body.days)).toEqual(["2026-01-03", "2026-01-30"]);

    // Fridays in January, with and without "Udelad særlige forhold".
    const fridays = await send(booker, "GET", "/reports/compare?from=2026-01-01&to=2026-01-31&weekday=5");
    expect(fridays.body.nights.map((n: Json) => [n.date, n.specialCondition])).toEqual([
      ["2026-01-02", "school_holiday"],
      ["2026-01-30", null],
    ]);
    const fridaysWithout = await send(
      booker,
      "GET",
      "/reports/compare?from=2026-01-01&to=2026-01-31&weekday=5&excludeSpecial=true",
    );
    expect(datesOf(fridaysWithout.body.nights)).toEqual(["2026-01-30"]);
  });

  it("can take the marking off again and refuses a note over 200 characters", async () => {
    await seedJanuary();
    await send(booker, "PATCH", "/opening-days/2026-01-02", { specialCondition: "other", specialConditionNote: "Snestorm" });

    const cleared = await send(booker, "PATCH", "/opening-days/2026-01-02", {
      specialCondition: null,
      specialConditionNote: null,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({ specialCondition: null, specialConditionNote: null });

    const tooLong = await send(booker, "PATCH", "/opening-days/2026-01-02", {
      specialCondition: "other",
      specialConditionNote: "x".repeat(201),
    });
    expect(tooLong.status).toBe(422);
  });
});

describe("deleteOpeningDay (data-model.md, Tilstande → Åbningsdag)", () => {
  it("the booker deletes a planned evening without registrations, and the history keeps it", async () => {
    const saturday = upcoming(6);
    const created = await send(booker, "POST", "/opening-days", {
      date: saturday,
      entrancePriceOre: 8000,
      events: [{ name: "Klubaften", organizerId: ids.crewA, djIds: [ids.alfa] }],
    });
    expect(created.status).toBe(201);

    const res = await send(booker, "DELETE", `/opening-days/${saturday}`);

    expect(res.status).toBe(204);
    expect(res.body).toBeNull();
    expect((await send(booker, "GET", `/opening-days/${saturday}`)).status).toBe(404);
    // The organizer and the DJ stay for the next evening.
    expect((await send(booker, "GET", "/organizers")).body).toHaveLength(2);

    // The event and the evening are deleted with user and old values. The deletion changes the
    // number of evenings the month's fixed costs are split on (FR-037).
    const entries = await historyOf(saturday);
    expect(entries.map((e) => [e.action, e.entityType, e.userId, e.affectsMonth])).toEqual([
      ["create", "opening_day", booker.user.id, monthOf(saturday)],
      ["create", "event", booker.user.id, null],
      ["delete", "event", booker.user.id, null],
      ["delete", "opening_day", booker.user.id, monthOf(saturday)],
    ]);
    expect(entries[2].oldValue).toEqual({ name: "Klubaften", type: "club_night", organizerId: ids.crewA, djIds: [ids.alfa] });
    expect(entries[3].oldValue).toMatchObject({ date: saturday, ageLimit: 21, entrancePriceOre: 8000, status: "planned" });

    // The date can be planned again, and its history shows the deleted evening.
    expect((await send(booker, "POST", "/opening-days", { date: saturday })).status).toBe(201);
    const history = await send(manager, "GET", `/opening-days/${saturday}/history`);
    expect(history.body.items.slice(1).map((e: Json) => [e.action, e.subject, e.oldText])).toEqual([
      ["delete", `Åbningsdag ${shown(saturday)}`, "Aldersgrænse: 21 år · Entrépris: 80,00 kr."],
      ["delete", "Event: Klubaften", "Navn: Klubaften · Type: Klubaften · Arrangør: Crew A · Lineup: DJ Alfa"],
      ["create", "Event: Klubaften", null],
      ["create", `Åbningsdag ${shown(saturday)}`, null],
    ]);
  });

  it("the manager may delete a planned evening on an earlier date", async () => {
    await insertOpeningDay(pastDate(3), { createdBy: booker.user.id });

    expect((await send(manager, "DELETE", `/opening-days/${pastDate(3)}`)).status).toBe(204);
    expect((await send(manager, "GET", `/opening-days/${pastDate(3)}`)).status).toBe(404);
  });

  it("refuses to delete an evening with registrations (409) and says which", async () => {
    const by = manager.user.id;
    const day = (date: string) => insertOpeningDay(date, { createdBy: by });
    // A source registered as missing is a registration too.
    await insertRevenue((await day("2026-01-02")).id, "wardrobe", null, by);
    await insertGuestCounts((await day("2026-01-03")).id, { paying: 10 }, by);
    await insertCashCount((await day("2026-01-09")).id, { differenceOre: 0 }, by);
    await insertNightReport((await day("2026-01-10")).id, { moodScore: 3 }, by);
    await insertExpense((await day("2026-01-16")).id, { amountOre: 100000, userId: by });
    const busy = await day("2026-01-17");
    await insertRevenue(busy.id, "entrance", 2452000, by);
    await insertExpense(busy.id, { amountOre: 100000, userId: by });

    for (const [date, what] of [
      ["2026-01-02", "indtægter"],
      ["2026-01-03", "gæstetal"],
      ["2026-01-09", "en kasseopgørelse"],
      ["2026-01-10", "en night report"],
      ["2026-01-16", "udgifter"],
      ["2026-01-17", "indtægter og udgifter"],
    ]) {
      const res = await send(manager, "DELETE", `/opening-days/${date}`);
      expect(res.status, date).toBe(409);
      expect(res.body.title, date).toBe(`Aftenen kan ikke slettes, fordi der er registreret ${what}.`);
      expect((await send(manager, "GET", `/opening-days/${date}`)).status, date).toBe(200);
    }
    expect((await send(booker, "DELETE", "/opening-days/2026-01-17")).status).toBe(409);
  });

  it("refuses to delete a closed evening (409), also for the manager", async () => {
    await insertOpeningDay("2026-01-03", { createdBy: manager.user.id, status: "closed" });

    for (const actor of [manager, booker]) {
      const res = await send(actor, "DELETE", "/opening-days/2026-01-03");
      expect(res.status).toBe(409);
      expect(res.body.title).toBe("En afsluttet aften kan ikke slettes.");
    }
    expect((await send(manager, "GET", "/opening-days/2026-01-03")).status).toBe(200);
  });

  it("gives 403 to the shift manager, 404 for a date without an evening and 422 for an invalid date", async () => {
    await insertOpeningDay(pastDate(1), { createdBy: booker.user.id });

    expect((await send(shiftManager, "DELETE", `/opening-days/${pastDate(1)}`)).status).toBe(403);
    expect((await send(shiftManager, "GET", `/opening-days/${pastDate(1)}`)).status).toBe(200);
    expect((await send(manager, "DELETE", "/opening-days/2026-03-03")).status).toBe(404);
    expect((await send(manager, "DELETE", "/opening-days/2026-13-01")).status).toBe(422);
  });
});
