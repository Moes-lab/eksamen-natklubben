import { and, asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  call,
  createUser,
  futureDate,
  getDb,
  insertDj,
  insertEvent,
  insertOpeningDay,
  insertOrganizer,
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

const today = () => pastDate(0);

async function historyFor(entityType: string) {
  return getDb()
    .select()
    .from(auditLog)
    .where(eq(auditLog.entityType, entityType))
    .orderBy(asc(auditLog.id));
}

describe("createOpeningDay", () => {
  it("suggests the age limit from the weekday (Friday 21, Monday 18)", async () => {
    const friday = await call("POST", "/opening-days", { cookie: manager.cookie, body: { date: "2030-01-04" } });
    const monday = await call("POST", "/opening-days", { cookie: manager.cookie, body: { date: "2030-01-07" } });

    expect(friday.status).toBe(201);
    expect(friday.body).toMatchObject({ date: "2030-01-04", weekday: 5, ageLimit: 21, status: "planned" });
    expect(monday.body).toMatchObject({ weekday: 1, ageLimit: 18 });
  });

  it("keeps an explicit age limit and creates events with lineup", async () => {
    const organizer = await insertOrganizer("Bassline");
    const dj = await insertDj("DJ Nord", "local");
    const res = await call("POST", "/opening-days", {
      cookie: booker.cookie,
      body: {
        date: "2030-01-05",
        ageLimit: 23,
        entrancePriceOre: 10000,
        events: [{ name: "Bass Night", organizerId: organizer.id, djIds: [dj.id], genre: "DnB" }],
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.ageLimit).toBe(23);
    expect(res.body.entrancePriceOre).toBe(10000);
    expect(res.body.createdBy.id).toBe(booker.user.id);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0]).toMatchObject({
      name: "Bass Night",
      organizer: { id: organizer.id, name: "Bassline" },
      djs: [{ id: dj.id, name: "DJ Nord" }],
    });
  });

  it("gives 409 for a date that already exists", async () => {
    await call("POST", "/opening-days", { cookie: manager.cookie, body: { date: "2030-01-04" } });
    const again = await call("POST", "/opening-days", { cookie: booker.cookie, body: { date: "2030-01-04" } });
    expect(again.status).toBe(409);
    expect(again.headers.get("content-type")).toContain("application/problem+json");
  });

  it("gives 422 for an age limit outside 16-30", async () => {
    const res = await call("POST", "/opening-days", {
      cookie: manager.cookie,
      body: { date: "2030-01-04", ageLimit: 12 },
    });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].path).toContain("ageLimit");
  });

  it("gives 422 for an unknown organizer in an event", async () => {
    const res = await call("POST", "/opening-days", {
      cookie: manager.cookie,
      body: { date: "2030-01-04", events: [{ name: "X", organizerId: 9999 }] },
    });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].path).toBe("events.0.organizerId");
  });
});

describe("getOpeningDay and searchOpeningDays", () => {
  it("returns the day with events and lineup", async () => {
    const dj = await insertDj("DJ Syd", "international");
    const day = await insertOpeningDay(pastDate(2), { createdBy: manager.user.id });
    await insertEvent(day.id, { name: "Early", type: "early_event", djIds: [dj.id] });

    const res = await call("GET", `/opening-days/${day.date}`, { cookie: booker.cookie });
    expect(res.status).toBe(200);
    expect(res.body.events[0]).toMatchObject({
      name: "Early",
      type: "early_event",
      djs: [{ name: "DJ Syd", origin: "international" }],
    });
  });

  it("gives 404 for an unknown date", async () => {
    const res = await call("GET", `/opening-days/${pastDate(100)}`, { cookie: manager.cookie });
    expect(res.status).toBe(404);
  });

  it("lists newest first", async () => {
    for (const date of [pastDate(5), pastDate(1), futureDate(3), pastDate(3)]) {
      await insertOpeningDay(date, { createdBy: manager.user.id });
    }
    const res = await call("GET", "/opening-days", { cookie: manager.cookie });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(4);
    expect(res.body.items.map((d: { date: string }) => d.date)).toEqual([
      futureDate(3),
      pastDate(1),
      pastDate(3),
      pastDate(5),
    ]);
  });

  it("filters by status and date range", async () => {
    await insertOpeningDay(pastDate(5), { createdBy: manager.user.id, status: "closed" });
    await insertOpeningDay(pastDate(2), { createdBy: manager.user.id });
    const closed = await call("GET", "/opening-days?status=closed", { cookie: manager.cookie });
    expect(closed.body.items.map((d: { date: string }) => d.date)).toEqual([pastDate(5)]);
    const range = await call("GET", `/opening-days?from=${pastDate(3)}&to=${pastDate(1)}`, {
      cookie: manager.cookie,
    });
    expect(range.body.items.map((d: { date: string }) => d.date)).toEqual([pastDate(2)]);
  });
});

describe("shift manager scope", () => {
  it("gives 403 for a day after the driftsdato", async () => {
    const day = await insertOpeningDay(futureDate(2), { createdBy: manager.user.id });
    const res = await call("GET", `/opening-days/${day.date}`, { cookie: shiftManager.cookie });
    expect(res.status).toBe(403);
  });

  it("gives 403 for a closed evening", async () => {
    const day = await insertOpeningDay(pastDate(2), { createdBy: manager.user.id, status: "closed" });
    const res = await call("GET", `/opening-days/${day.date}`, { cookie: shiftManager.cookie });
    expect(res.status).toBe(403);
  });

  it("may read its own evening (planned, date <= driftsdato)", async () => {
    const day = await insertOpeningDay(today(), { createdBy: manager.user.id });
    const res = await call("GET", `/opening-days/${day.date}`, { cookie: shiftManager.cookie });
    expect(res.status).toBe(200);
  });

  it("only lists days in scope", async () => {
    await insertOpeningDay(pastDate(1), { createdBy: manager.user.id });
    await insertOpeningDay(pastDate(2), { createdBy: manager.user.id, status: "closed" });
    await insertOpeningDay(futureDate(1), { createdBy: manager.user.id });
    const res = await call("GET", "/opening-days", { cookie: shiftManager.cookie });
    expect(res.status).toBe(200);
    expect(res.body.items.map((d: { date: string }) => d.date)).toEqual([pastDate(1)]);
    expect(res.body.total).toBe(1);
  });

  it("may create the evening for a date <= driftsdato, but not later", async () => {
    const own = await call("POST", "/opening-days", { cookie: shiftManager.cookie, body: { date: today() } });
    expect(own.status).toBe(201);
    const earlier = await call("POST", "/opening-days", { cookie: shiftManager.cookie, body: { date: pastDate(1) } });
    expect(earlier.status).toBe(201);
    const later = await call("POST", "/opening-days", { cookie: shiftManager.cookie, body: { date: futureDate(1) } });
    expect(later.status).toBe(403);
  });
});

describe("updateOpeningDay role rules", () => {
  it("shift manager may change age limit and entrance price in scope", async () => {
    const day = await insertOpeningDay(today(), { createdBy: manager.user.id });
    const res = await call("PATCH", `/opening-days/${day.date}`, {
      cookie: shiftManager.cookie,
      body: { ageLimit: 20, entrancePriceOre: 7500 },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ageLimit: 20, entrancePriceOre: 7500 });
  });

  it("shift manager may not change special conditions", async () => {
    const day = await insertOpeningDay(today(), { createdBy: manager.user.id });
    const res = await call("PATCH", `/opening-days/${day.date}`, {
      cookie: shiftManager.cookie,
      body: { specialCondition: "school_holiday" },
    });
    expect(res.status).toBe(403);
  });

  it("shift manager gets 403 outside scope", async () => {
    const future = await insertOpeningDay(futureDate(1), { createdBy: manager.user.id });
    const closed = await insertOpeningDay(pastDate(1), { createdBy: manager.user.id, status: "closed" });
    for (const date of [future.date, closed.date]) {
      const res = await call("PATCH", `/opening-days/${date}`, { cookie: shiftManager.cookie, body: { ageLimit: 20 } });
      expect(res.status).toBe(403);
    }
  });

  it("booker may change all fields on a planned day", async () => {
    const day = await insertOpeningDay(futureDate(5), { createdBy: manager.user.id });
    const res = await call("PATCH", `/opening-days/${day.date}`, {
      cookie: booker.cookie,
      body: { ageLimit: 22, entrancePriceOre: 5000, specialCondition: "public_holiday", specialConditionNote: "Pinse" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ageLimit: 22, specialCondition: "public_holiday", specialConditionNote: "Pinse" });
  });

  it("booker on a closed day may only change special conditions", async () => {
    const day = await insertOpeningDay(pastDate(3), { createdBy: manager.user.id, status: "closed", ageLimit: 21 });
    const blocked = await call("PATCH", `/opening-days/${day.date}`, { cookie: booker.cookie, body: { ageLimit: 18 } });
    expect(blocked.status).toBe(403);
    const mixed = await call("PATCH", `/opening-days/${day.date}`, {
      cookie: booker.cookie,
      body: { specialCondition: "other", entrancePriceOre: 100 },
    });
    expect(mixed.status).toBe(403);

    const allowed = await call("PATCH", `/opening-days/${day.date}`, {
      cookie: booker.cookie,
      body: { specialCondition: "other", specialConditionNote: "Lukket selskab" },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.body.specialCondition).toBe("other");
  });

  it("manager may change a closed day", async () => {
    const day = await insertOpeningDay(pastDate(3), { createdBy: manager.user.id, status: "closed" });
    const res = await call("PATCH", `/opening-days/${day.date}`, { cookie: manager.cookie, body: { ageLimit: 19 } });
    expect(res.status).toBe(200);
  });

  it("gives 404 for an unknown date and 422 for an empty body", async () => {
    const missing = await call("PATCH", `/opening-days/${pastDate(50)}`, { cookie: manager.cookie, body: { ageLimit: 19 } });
    expect(missing.status).toBe(404);
    const day = await insertOpeningDay(pastDate(1), { createdBy: manager.user.id });
    const empty = await call("PATCH", `/opening-days/${day.date}`, { cookie: manager.cookie, body: {} });
    expect(empty.status).toBe(422);
  });

  it("writes one history entry per changed field with old and new value (SC-008)", async () => {
    const day = await insertOpeningDay(today(), { createdBy: manager.user.id, ageLimit: 18, entrancePriceOre: null });
    const before = Date.now();
    await call("PATCH", `/opening-days/${day.date}`, {
      cookie: shiftManager.cookie,
      body: { ageLimit: 21, entrancePriceOre: 8000 },
    });

    const entries = (await historyFor("opening_day")).filter((e) => e.action === "update");
    expect(entries).toHaveLength(2);
    const ageEntry = entries.find((e) => e.field === "ageLimit")!;
    expect(ageEntry).toMatchObject({
      userId: shiftManager.user.id,
      openingDayDate: day.date,
      oldValue: 18,
      newValue: 21,
    });
    expect(ageEntry.occurredAt.getTime()).toBeGreaterThanOrEqual(before - 5000);
    expect(entries.find((e) => e.field === "entrancePriceOre")).toMatchObject({ oldValue: null, newValue: 8000 });
  });
});

describe("events", () => {
  it("addEvent, updateEvent and deleteEvent with history", async () => {
    const day = await insertOpeningDay(futureDate(7), { createdBy: manager.user.id });
    const dj1 = await insertDj("DJ Et");
    const dj2 = await insertDj("DJ To");
    const organizer = await insertOrganizer("Natholdet");

    const added = await call("POST", `/opening-days/${day.date}/events`, {
      cookie: booker.cookie,
      body: { name: "Koncert", type: "concert", djIds: [dj1.id] },
    });
    expect(added.status).toBe(201);
    const eventId = added.body.id as number;
    expect(added.body).toMatchObject({ name: "Koncert", type: "concert", djs: [{ id: dj1.id }] });

    // Lineup change (cancellation): swap DJ and set the organizer
    const updated = await call("PATCH", `/events/${eventId}`, {
      cookie: booker.cookie,
      body: { djIds: [dj2.id], organizerId: organizer.id },
    });
    expect(updated.status).toBe(200);
    expect(updated.body.djs.map((d: { id: number }) => d.id)).toEqual([dj2.id]);
    expect(updated.body.organizer).toMatchObject({ id: organizer.id });

    const removed = await call("DELETE", `/events/${eventId}`, { cookie: booker.cookie });
    expect(removed.status).toBe(204);
    const gone = await call("GET", `/opening-days/${day.date}`, { cookie: booker.cookie });
    expect(gone.body.events).toHaveLength(0);

    const history = await historyFor("event");
    expect(history.map((h) => h.action)).toEqual(expect.arrayContaining(["create", "update", "delete"]));
    expect(history.every((h) => h.userId === booker.user.id && h.openingDayDate === day.date)).toBe(true);
    const lineup = history.find((h) => h.action === "update" && h.field === "djIds")!;
    expect(lineup.oldValue).toEqual([dj1.id]);
    expect(lineup.newValue).toEqual([dj2.id]);
  });

  it("gives 404 for an unknown day or event and 422 for an unknown DJ", async () => {
    const day = await insertOpeningDay(futureDate(7), { createdBy: manager.user.id });
    const noDay = await call("POST", `/opening-days/${pastDate(60)}/events`, { cookie: manager.cookie, body: { name: "X" } });
    expect(noDay.status).toBe(404);
    const noEvent = await call("DELETE", "/events/9999", { cookie: manager.cookie });
    expect(noEvent.status).toBe(404);
    const noDj = await call("POST", `/opening-days/${day.date}/events`, {
      cookie: manager.cookie,
      body: { name: "X", djIds: [9999] },
    });
    expect(noDj.status).toBe(422);
  });

  it("booker may not change events on a closed day", async () => {
    const day = await insertOpeningDay(pastDate(2), { createdBy: manager.user.id, status: "closed" });
    const event = await insertEvent(day.id);
    expect((await call("POST", `/opening-days/${day.date}/events`, { cookie: booker.cookie, body: { name: "Y" } })).status).toBe(403);
    expect((await call("PATCH", `/events/${event.id}`, { cookie: booker.cookie, body: { name: "Y" } })).status).toBe(403);
    expect((await call("DELETE", `/events/${event.id}`, { cookie: booker.cookie })).status).toBe(403);
    expect((await call("DELETE", `/events/${event.id}`, { cookie: manager.cookie })).status).toBe(204);
  });

  it("shift manager only changes events in scope", async () => {
    const own = await insertOpeningDay(today(), { createdBy: manager.user.id });
    const future = await insertOpeningDay(futureDate(2), { createdBy: manager.user.id });
    const closed = await insertOpeningDay(pastDate(2), { createdBy: manager.user.id, status: "closed" });
    const ok = await call("POST", `/opening-days/${own.date}/events`, { cookie: shiftManager.cookie, body: { name: "Early", type: "early_event" } });
    expect(ok.status).toBe(201);
    for (const date of [future.date, closed.date]) {
      const res = await call("POST", `/opening-days/${date}/events`, { cookie: shiftManager.cookie, body: { name: "Nej" } });
      expect(res.status).toBe(403);
    }
    const futureEvent = await insertEvent(future.id);
    expect((await call("PATCH", `/events/${futureEvent.id}`, { cookie: shiftManager.cookie, body: { name: "Nej" } })).status).toBe(403);
    expect((await call("DELETE", `/events/${futureEvent.id}`, { cookie: shiftManager.cookie })).status).toBe(403);
  });
});

describe("organizers and DJs", () => {
  it("names are unique regardless of case (409)", async () => {
    const first = await call("POST", "/organizers", { cookie: booker.cookie, body: { name: "Klub Nord" } });
    expect(first.status).toBe(201);
    const clash = await call("POST", "/organizers", { cookie: shiftManager.cookie, body: { name: "  klub NORD " } });
    expect(clash.status).toBe(409);

    const dj = await call("POST", "/djs", { cookie: booker.cookie, body: { name: "DJ Æbleskive", origin: "local" } });
    expect(dj.status).toBe(201);
    const djClash = await call("POST", "/djs", { cookie: manager.cookie, body: { name: "dj æbleskive" } });
    expect(djClash.status).toBe(409);
  });

  it("409 on rename to an existing name and history on create", async () => {
    await call("POST", "/organizers", { cookie: booker.cookie, body: { name: "Alfa" } });
    const beta = await call("POST", "/organizers", { cookie: booker.cookie, body: { name: "Beta" } });
    const rename = await call("PATCH", `/organizers/${beta.body.id}`, { cookie: booker.cookie, body: { name: "ALFA" } });
    expect(rename.status).toBe(409);

    const ok = await call("PATCH", `/organizers/${beta.body.id}`, { cookie: manager.cookie, body: { name: "Gamma" } });
    expect(ok.status).toBe(200);
    const history = await historyFor("organizer");
    expect(history.map((h) => h.action)).toEqual(["create", "create", "update"]);
    expect(history[2]).toMatchObject({ field: "name", oldValue: "Beta", newValue: "Gamma", userId: manager.user.id });
  });

  it("shift manager may list and create but not rename", async () => {
    const created = await call("POST", "/organizers", { cookie: shiftManager.cookie, body: { name: "Delta" } });
    expect(created.status).toBe(201);
    expect((await call("GET", "/organizers", { cookie: shiftManager.cookie })).status).toBe(200);
    const rename = await call("PATCH", `/organizers/${created.body.id}`, { cookie: shiftManager.cookie, body: { name: "Delta2" } });
    expect(rename.status).toBe(403);
  });
});

describe("history of a created day (SC-008)", () => {
  it("records user, time and new value for the day and its events", async () => {
    const res = await call("POST", "/opening-days", {
      cookie: booker.cookie,
      body: { date: "2030-01-11", events: [{ name: "Fest" }] },
    });
    expect(res.status).toBe(201);
    const dayEntries = await historyFor("opening_day");
    const eventEntries = await historyFor("event");
    expect(dayEntries).toHaveLength(1);
    expect(eventEntries).toHaveLength(1);
    for (const e of [...dayEntries, ...eventEntries]) {
      expect(e.userId).toBe(booker.user.id);
      expect(e.action).toBe("create");
      expect(e.openingDayDate).toBe("2030-01-11");
      expect(e.newValue).not.toBeNull();
      expect(e.occurredAt).toBeInstanceOf(Date);
    }
  });

  it("never stores password hashes in the history", async () => {
    await createUser("manager");
    const all = await getDb().select().from(auditLog).where(and(eq(auditLog.entityType, "user")));
    expect(JSON.stringify(all)).not.toContain("argon2");
  });
});
