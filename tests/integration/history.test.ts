import { asc, desc, gt } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  call,
  categoryId,
  getDb,
  insertDj,
  insertOrganizer,
  loginAs,
  loginWith,
  resetDb,
  type ApiResponse,
  type Json,
} from "../support/api";

// US6 (T118): every write operation leaves history entries with user and time, and corrections
// with old and new value (SC-008, FR-030). The manager reads an evening's history newest first,
// with the changes in the same month that affect the share of fixed costs (quickstart V8 step 6,
// US-06, FR-031).

type Actor = { cookie: string; user: { id: number; username: string } };
let manager: Actor;
let shiftManager: Actor;
let booker: Actor;

const V8 = "2026-01-03";

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  shiftManager = await loginAs("shift_manager");
  booker = await loginAs("booker");
});

const send = (actor: Actor, method: string, path: string, body?: unknown) =>
  call(method, path, { cookie: actor.cookie, body });

/** Checks the status and returns the body. */
async function ok(response: Promise<ApiResponse>, status = 200): Promise<Json> {
  const res = await response;
  expect(res.status, `${status} expected: ${JSON.stringify(res.body)}`).toBe(status);
  return res.body;
}

const history = (date: string, actor: Actor = manager, query = "") =>
  call("GET", `/opening-days/${date}/history${query}`, { cookie: actor.cookie });

describe("every write operation is traced (SC-008)", () => {
  type Expected = {
    status: number;
    action: "create" | "update" | "delete" | "close";
    entityType: string;
    /** The fields a correction must have entries for */
    fields?: string[];
  };

  const traced = new Set<string>();

  async function lastAuditId(): Promise<number> {
    const [row] = await getDb().select({ id: auditLog.id }).from(auditLog).orderBy(desc(auditLog.id)).limit(1);
    return row?.id ?? 0;
  }

  /** Runs one write operation and checks the history entries it leaves. */
  async function expectTraced(
    operationId: string,
    actor: Actor,
    run: () => Promise<ApiResponse>,
    expected: Expected,
  ): Promise<Json> {
    const before = await lastAuditId();
    const res = await run();
    expect(res.status, `${operationId}: ${JSON.stringify(res.body)}`).toBe(expected.status);

    const entries = await getDb().select().from(auditLog).where(gt(auditLog.id, before)).orderBy(asc(auditLog.id));
    expect(entries.length, `${operationId} wrote no history`).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry, operationId).toMatchObject({
        userId: actor.user.id,
        action: expected.action,
        entityType: expected.entityType,
      });
      expect(Math.abs(entry.occurredAt.getTime() - Date.now()), operationId).toBeLessThan(60_000);
      if (expected.action === "update") {
        expect(entry.field, operationId).not.toBeNull();
        expect(entry.oldValue, operationId).not.toEqual(entry.newValue);
      }
      if (expected.action === "create" || expected.action === "close") {
        expect(entry.newValue, operationId).not.toBeNull();
      }
      if (expected.action === "delete") expect(entry.oldValue, operationId).not.toBeNull();
    }
    if (expected.fields) {
      expect(entries.map((e) => e.field).sort(), operationId).toEqual([...expected.fields].sort());
    }
    traced.add(operationId);
    return res.body;
  }

  it("leaves entries with user, time and old and new value for every write operation", async () => {
    // Organizers and DJs
    const organizer = await expectTraced(
      "createOrganizer",
      booker,
      () => send(booker, "POST", "/organizers", { name: "Crew A" }),
      { status: 201, action: "create", entityType: "organizer" },
    );
    await expectTraced(
      "updateOrganizer",
      booker,
      () => send(booker, "PATCH", `/organizers/${organizer.id}`, { name: "Crew A/S" }),
      { status: 200, action: "update", entityType: "organizer", fields: ["name"] },
    );
    const dj = await expectTraced(
      "createDj",
      shiftManager,
      () => send(shiftManager, "POST", "/djs", { name: "DJ Alfa", origin: "local" }),
      { status: 201, action: "create", entityType: "dj" },
    );
    await expectTraced(
      "updateDj",
      manager,
      () => send(manager, "PATCH", `/djs/${dj.id}`, { origin: "international" }),
      { status: 200, action: "update", entityType: "dj", fields: ["origin"] },
    );

    // The opening day and its events
    await expectTraced(
      "createOpeningDay",
      booker,
      () => send(booker, "POST", "/opening-days", { date: V8, ageLimit: 21, entrancePriceOre: 6000 }),
      { status: 201, action: "create", entityType: "opening_day" },
    );
    await expectTraced(
      "updateOpeningDay",
      booker,
      () => send(booker, "PATCH", `/opening-days/${V8}`, { ageLimit: 18 }),
      { status: 200, action: "update", entityType: "opening_day", fields: ["ageLimit"] },
    );
    const event = await expectTraced(
      "addEvent",
      booker,
      () =>
        send(booker, "POST", `/opening-days/${V8}/events`, {
          name: "Klubaften",
          type: "club_night",
          organizerId: organizer.id,
          djIds: [dj.id],
        }),
      { status: 201, action: "create", entityType: "event" },
    );
    await expectTraced(
      "updateEvent",
      shiftManager,
      () => send(shiftManager, "PATCH", `/events/${event.id}`, { genre: "House" }),
      { status: 200, action: "update", entityType: "event", fields: ["genre"] },
    );
    const cancelled = await ok(
      send(booker, "POST", `/opening-days/${V8}/events`, { name: "Aflyst koncert", type: "concert" }),
      201,
    );
    await expectTraced("deleteEvent", booker, () => send(booker, "DELETE", `/events/${cancelled.id}`), {
      status: 204,
      action: "delete",
      entityType: "event",
    });
    // A planned evening without registrations can be deleted again (US-19).
    await ok(send(booker, "POST", "/opening-days", { date: "2026-01-02" }), 201);
    await expectTraced("deleteOpeningDay", booker, () => send(booker, "DELETE", "/opening-days/2026-01-02"), {
      status: 204,
      action: "delete",
      entityType: "opening_day",
    });

    // Registration: first time and a correction of each part
    const put = (part: string, body: unknown) => () => send(shiftManager, "PUT", `/opening-days/${V8}/${part}`, body);
    await expectTraced("putRevenue", shiftManager, put("revenues/entrance", { status: "registered", amountOre: 2242000 }), {
      status: 200,
      action: "create",
      entityType: "revenue",
    });
    await expectTraced("putRevenue", shiftManager, put("revenues/entrance", { status: "registered", amountOre: 2252000 }), {
      status: 200,
      action: "update",
      entityType: "revenue",
      fields: ["amountOre"],
    });
    await expectTraced(
      "putGuestCounts",
      shiftManager,
      put("guest-counts", { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 }),
      { status: 200, action: "create", entityType: "guest_counts" },
    );
    await expectTraced("putGuestCounts", shiftManager, put("guest-counts", { companions: 9 }), {
      status: 200,
      action: "update",
      entityType: "guest_counts",
      fields: ["companions"],
    });
    await expectTraced(
      "putCashCount",
      shiftManager,
      put("cash-count", { differenceOre: -7000, floatStartOre: 69000, cashTotalOre: 167000 }),
      { status: 200, action: "create", entityType: "cash_count" },
    );
    await expectTraced("putCashCount", shiftManager, put("cash-count", { differenceOre: -5000 }), {
      status: 200,
      action: "update",
      entityType: "cash_count",
      fields: ["differenceOre"],
    });
    await expectTraced(
      "putNightReport",
      shiftManager,
      put("night-report", { moodScore: 4, narrative: "Fuldt hus fra midnat." }),
      { status: 200, action: "create", entityType: "night_report" },
    );
    await expectTraced("putNightReport", shiftManager, put("night-report", { moodScore: 5 }), {
      status: 200,
      action: "update",
      entityType: "night_report",
      fields: ["moodScore"],
    });

    // Expenses
    const djFee = await categoryId("DJ-honorar");
    const created = await expectTraced(
      "createExpense",
      booker,
      () => send(booker, "POST", "/expenses", { categoryId: djFee, amountOre: 800000, djId: dj.id, dates: [V8] }),
      { status: 201, action: "create", entityType: "expense" },
    );
    const expenseId = created.items[0].id;
    await expectTraced(
      "updateExpense",
      booker,
      () => send(booker, "PATCH", `/expenses/${expenseId}`, { amountOre: 850000 }),
      { status: 200, action: "update", entityType: "expense", fields: ["amountOre"] },
    );
    await expectTraced("deleteExpense", booker, () => send(booker, "DELETE", `/expenses/${expenseId}`), {
      status: 204,
      action: "delete",
      entityType: "expense",
    });

    // Fixed costs
    const rent = await categoryId("Husleje");
    const fixed = await expectTraced(
      "createFixedCost",
      manager,
      () => send(manager, "POST", "/fixed-costs", { month: "2026-01", categoryId: rent, amountOre: 6000000 }),
      { status: 201, action: "create", entityType: "fixed_cost" },
    );
    await expectTraced(
      "updateFixedCost",
      manager,
      () => send(manager, "PATCH", `/fixed-costs/${fixed.id}`, { amountOre: 6100000 }),
      { status: 200, action: "update", entityType: "fixed_cost", fields: ["amountOre"] },
    );
    await expectTraced("deleteFixedCost", manager, () => send(manager, "DELETE", `/fixed-costs/${fixed.id}`), {
      status: 204,
      action: "delete",
      entityType: "fixed_cost",
    });

    // Expense categories and goals (US8)
    const category = await expectTraced(
      "createExpenseCategory",
      manager,
      () => send(manager, "POST", "/expense-categories", { name: "Varekøb bar", group: "bar" }),
      { status: 201, action: "create", entityType: "expense_category" },
    );
    await expectTraced(
      "updateExpenseCategory",
      manager,
      () => send(manager, "PATCH", `/expense-categories/${category.id}`, { name: "Varekøb til bar", isHidden: true }),
      { status: 200, action: "update", entityType: "expense_category", fields: ["name", "isHidden"] },
    );
    await expectTraced(
      "deleteExpenseCategory",
      manager,
      () => send(manager, "DELETE", `/expense-categories/${category.id}`),
      { status: 204, action: "delete", entityType: "expense_category" },
    );
    await expectTraced(
      "replaceGoals",
      manager,
      () => send(manager, "PUT", "/goals", { goals: [{ weekday: 6, metric: "paying_guests", target: 550 }] }),
      { status: 200, action: "create", entityType: "goal" },
    );

    // Closing the evening once everything is registered
    for (const [source, body] of [
      ["main_bar", { status: "registered", amountOre: 4469000 }],
      ["backyard", { status: "closed" }],
      ["wardrobe", { status: "registered", amountOre: 594000 }],
    ] as const) {
      await ok(send(shiftManager, "PUT", `/opening-days/${V8}/revenues/${source}`, body));
    }
    await expectTraced("closeOpeningDay", shiftManager, () => send(shiftManager, "POST", `/opening-days/${V8}/close`), {
      status: 200,
      action: "close",
      entityType: "opening_day",
    });

    // Users: created by the manager, then the user's own first password change
    const user = await expectTraced(
      "createUser",
      manager,
      () =>
        send(manager, "POST", "/users", {
          username: "vagt2",
          role: "shift_manager",
          initialPassword: "startkode-1234",
        }),
      { status: 201, action: "create", entityType: "user" },
    );
    await expectTraced(
      "updateUser",
      manager,
      () => send(manager, "PATCH", `/users/${user.id}`, { displayName: "Vagt 2" }),
      { status: 200, action: "update", entityType: "user", fields: ["displayName"] },
    );
    const self: Actor = { cookie: await loginWith("vagt2", "startkode-1234"), user: { id: user.id, username: "vagt2" } };
    await expectTraced(
      "changePassword",
      self,
      () => send(self, "POST", "/auth/password", { currentPassword: "startkode-1234", newPassword: "egen-kode-56789" }),
      { status: 204, action: "update", entityType: "user", fields: ["mustChangePassword"] },
    );

    // Passwords and hashes never reach the history (data-model.md, audit_log)
    const everything = JSON.stringify(await getDb().select().from(auditLog));
    for (const secret of ["startkode-1234", "egen-kode-56789", "passwordHash", "$argon2"]) {
      expect(everything).not.toContain(secret);
    }

    // The sequence covers every write operation in the generated OpenAPI document, so a new
    // operation without history fails here.
    const doc = await ok(send(manager, "GET", "/openapi.json"));
    const writes = Object.values(doc.paths as Record<string, Record<string, { operationId: string }>>)
      .flatMap((item) => ["put", "post", "patch", "delete"].flatMap((m) => (item[m] ? [item[m].operationId] : [])))
      .filter((id) => id !== "login" && id !== "logout");
    expect([...traced].sort()).toEqual([...new Set(writes)].sort());
  });
});

describe("getHistory (quickstart V8 step 6)", () => {
  /** Quickstart V8 through the API, with entries on other dates and in another month around it. */
  async function seedV8() {
    const crewA = await insertOrganizer("Crew A");
    const crewB = await insertOrganizer("Crew B");
    const alfa = await insertDj("DJ Alfa", "local");
    const rent = await categoryId("Husleje");
    const revenue = (date: string, source: string, body: unknown, actor = shiftManager) =>
      ok(send(actor, "PUT", `/opening-days/${date}/revenues/${source}`, body));

    await ok(
      send(manager, "POST", "/opening-days", {
        date: V8,
        ageLimit: 18,
        entrancePriceOre: 6000,
        events: [{ name: "Klubaften", type: "club_night", organizerId: crewA.id, djIds: [alfa.id] }],
      }),
      201,
    );
    await revenue(V8, "entrance", { status: "registered", amountOre: 2242000 });
    await revenue(V8, "main_bar", { status: "registered", amountOre: 4469000 });
    await revenue(V8, "backyard", { status: "closed" });
    await revenue(V8, "wardrobe", { status: "registered", amountOre: 594000 });

    // Other evenings: only the creation of 2026-01-24 changes the share for January
    await ok(
      send(shiftManager, "POST", "/opening-days", {
        date: "2026-01-24",
        ageLimit: 18,
        events: [{ name: "Klubaften", organizerId: crewB.id }],
      }),
      201,
    );
    await revenue("2026-01-24", "entrance", { status: "registered", amountOre: 400000 });
    await ok(send(manager, "POST", "/opening-days", { date: "2026-02-07", ageLimit: 18 }), 201);
    await ok(send(manager, "POST", "/fixed-costs", { month: "2026-01", categoryId: rent, amountOre: 6000000 }), 201);
    await ok(send(manager, "POST", "/fixed-costs", { month: "2026-02", categoryId: rent, amountOre: 6000000 }), 201);

    // V8 steps 2, 3 and 5
    await revenue(V8, "entrance", { status: "registered", amountOre: 2252000 });
    await ok(
      send(shiftManager, "PUT", `/opening-days/${V8}/guest-counts`, {
        paying: 520,
        guestList: 35,
        regularPlusOne: 20,
        companions: 8,
      }),
    );
    await ok(
      send(shiftManager, "PUT", `/opening-days/${V8}/cash-count`, {
        differenceOre: -7000,
        floatStartOre: 69000,
        cashTotalOre: 167000,
      }),
    );
    await ok(
      send(shiftManager, "PUT", `/opening-days/${V8}/night-report`, { moodScore: 4, narrative: "Fuldt hus fra midnat." }),
    );
    await ok(send(shiftManager, "POST", `/opening-days/${V8}/close`));
    await revenue(V8, "wardrobe", { status: "registered", amountOre: 600000 }, manager);
  }

  const describeRows = (items: Json[]) =>
    items.map((e) => [e.user?.username ?? null, e.action, e.subject, e.fieldLabel, e.oldText, e.newText]);

  it("shows the evening's entries and the month's changes to the share, newest first", async () => {
    await seedV8();
    const m = manager.user.username;
    const s = shiftManager.user.username;

    const res = await history(V8);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 14, limit: 50, offset: 0 });
    expect(describeRows(res.body.items)).toEqual([
      [m, "update", "Garderobe", "Beløb", "5.940,00 kr.", "6.000,00 kr."],
      [s, "close", "Åbningsdag 03.01.2026", "Status", "Planlagt", "Afsluttet"],
      [s, "create", "Night report", null, null, "Stemning: 4 af 5 · Aftenens forløb: Fuldt hus fra midnat."],
      [
        s,
        "create",
        "Kasseopgørelse",
        null,
        null,
        "Kassedifference: -70,00 kr. · Byttepenge ved start: 690,00 kr. · Kontant i alt: 1.670,00 kr.",
      ],
      [s, "create", "Gæstetal", null, null, "Betalende gæster: 520 · Gæsteliste: 35 · Bakkemønt: 20 · Ledsagere: 8"],
      [s, "update", "Entré", "Beløb", "22.420,00 kr.", "22.520,00 kr."],
      [m, "create", "Fast udgift: Husleje (januar 2026)", null, null, "Beløb: 60.000,00 kr."],
      [s, "create", "Åbningsdag 24.01.2026", null, null, "Aldersgrænse: 18 år"],
      [s, "create", "Garderobe", null, null, "5.940,00 kr."],
      [s, "create", "Udebar", null, null, "Lukket (0,00 kr.)"],
      [s, "create", "Indebar", null, null, "44.690,00 kr."],
      [s, "create", "Entré", null, null, "22.420,00 kr."],
      [m, "create", "Event: Klubaften", null, null, "Navn: Klubaften · Type: Klubaften · Arrangør: Crew A · Lineup: DJ Alfa"],
      [m, "create", "Åbningsdag 03.01.2026", null, null, "Aldersgrænse: 18 år · Entrépris: 60,00 kr."],
    ]);

    // Changes that affect the month's share of fixed costs are marked (FR-037)
    expect(res.body.items.map((e: Json) => e.affectsMonth)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      "2026-01",
      "2026-01",
      null,
      null,
      null,
      null,
      null,
      "2026-01",
    ]);

    // The raw values stay available next to the formatted ones
    expect(res.body.items[5]).toMatchObject({
      action: "update",
      entityType: "revenue",
      field: "amountOre",
      oldValue: 2242000,
      newValue: 2252000,
      openingDayDate: V8,
      user: { id: shiftManager.user.id, username: s, displayName: null },
    });
    expect(res.body.items[6]).toMatchObject({ entityType: "fixed_cost", openingDayDate: null });
    const times = res.body.items.map((e: Json) => Date.parse(e.occurredAt));
    expect(times.every((t: number) => Number.isFinite(t))).toBe(true);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it("names what each entry is about, also after renaming and deletion", async () => {
    const alfa = await insertDj("DJ Alfa", "local");
    const m = manager.user.username;
    const b = booker.user.username;

    await ok(send(manager, "POST", "/opening-days", { date: "2026-01-17", ageLimit: 18 }), 201);
    const event = await ok(
      send(manager, "POST", "/opening-days/2026-01-17/events", { name: "Metalkoncert", type: "early_event" }),
      201,
    );
    await ok(send(manager, "PATCH", `/events/${event.id}`, { name: "Metalaften" }));
    const created = await ok(
      send(booker, "POST", "/expenses", {
        categoryId: await categoryId("Hotel"),
        amountOre: 150000,
        description: "Værelse til DJ",
        dates: ["2026-01-17"],
      }),
      201,
    );
    const expenseId = created.items[0].id;
    await ok(send(booker, "PATCH", `/expenses/${expenseId}`, { amountOre: 120000 }));
    await ok(send(booker, "DELETE", `/expenses/${expenseId}`), 204);
    await ok(send(manager, "PATCH", "/opening-days/2026-01-17", { specialCondition: "school_holiday" }));
    await ok(send(manager, "PATCH", `/events/${event.id}`, { djIds: [alfa.id] }));
    const fixed = await ok(
      send(manager, "POST", "/fixed-costs", {
        month: "2026-01",
        categoryId: await categoryId("Husleje"),
        amountOre: 6000000,
      }),
      201,
    );
    await ok(send(manager, "PATCH", `/fixed-costs/${fixed.id}`, { amountOre: 6100000, note: "Ny lejekontrakt" }));

    const res = await history("2026-01-17");

    expect(res.status).toBe(200);
    expect(describeRows(res.body.items)).toEqual([
      [m, "update", "Fast udgift: Husleje (januar 2026)", "Note", "–", "Ny lejekontrakt"],
      [m, "update", "Fast udgift: Husleje (januar 2026)", "Beløb", "60.000,00 kr.", "61.000,00 kr."],
      [m, "create", "Fast udgift: Husleje (januar 2026)", null, null, "Beløb: 60.000,00 kr."],
      [m, "update", "Event: Metalaften", "Lineup", "Ingen", "DJ Alfa"],
      [m, "update", "Åbningsdag 17.01.2026", "Særlige forhold", "Intet", "Skoleferie"],
      [b, "delete", "Udgift: Hotel", null, "Beløb: 1.200,00 kr. · Beskrivelse: Værelse til DJ", null],
      [b, "update", "Udgift: Hotel", "Beløb", "1.500,00 kr.", "1.200,00 kr."],
      [b, "create", "Udgift: Hotel", null, null, "Beløb: 1.500,00 kr. · Beskrivelse: Værelse til DJ"],
      [m, "update", "Event: Metalaften", "Navn", "Metalkoncert", "Metalaften"],
      [m, "create", "Event: Metalaften", null, null, "Navn: Metalkoncert · Type: Early event"],
      [m, "create", "Åbningsdag 17.01.2026", null, null, "Aldersgrænse: 18 år"],
    ]);
  });

  it("pages with limit and offset and keeps the total", async () => {
    await seedV8();

    const first = (await history(V8, manager, "?limit=5")).body;
    expect(first).toMatchObject({ total: 14, limit: 5, offset: 0 });
    expect(first.items.map((e: Json) => e.subject)).toEqual([
      "Garderobe",
      "Åbningsdag 03.01.2026",
      "Night report",
      "Kasseopgørelse",
      "Gæstetal",
    ]);

    const last = (await history(V8, manager, "?limit=5&offset=10")).body;
    expect(last).toMatchObject({ total: 14, limit: 5, offset: 10 });
    expect(last.items.map((e: Json) => e.subject)).toEqual([
      "Indebar",
      "Entré",
      "Event: Klubaften",
      "Åbningsdag 03.01.2026",
    ]);
    expect((await history(V8, manager, "?offset=20")).body).toMatchObject({ items: [], total: 14 });
  });

  it("only the manager may read the history", async () => {
    await ok(send(manager, "POST", "/opening-days", { date: V8 }), 201);

    expect((await history(V8, shiftManager)).status).toBe(403);
    expect((await history(V8, booker)).status).toBe(403);
    expect((await history("2026-01-05")).status).toBe(404);
    expect((await call("GET", `/opening-days/${V8}/history`)).status).toBe(401);
  });

  it("rejects limit and offset outside the allowed range", async () => {
    await ok(send(manager, "POST", "/opening-days", { date: V8 }), 201);

    for (const query of ["?limit=0", "?limit=201", "?offset=-1", "?limit=abc"]) {
      expect((await history(V8, manager, query)).status, query).toBe(422);
    }
    expect((await history(V8, manager, "?limit=200")).status).toBe(200);
  });
});
