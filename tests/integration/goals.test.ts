import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  call,
  getDb,
  insertEvent,
  insertExpense,
  insertFixedCost,
  insertGuestCounts,
  insertOpeningDay,
  insertRevenue,
  loginAs,
  resetDb,
  type ApiResponse,
  type Json,
} from "../support/api";

// US8 (T135): the manager sets goals per weekday for paying guests, contribution and full
// result. Evenings below a goal are marked in the overview and the evening's result; without
// goals nothing is marked (US-09, FR-032, quickstart V11 step 3).

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;

const JANUARY = "from=2026-01-01&to=2026-01-31";
const SATURDAY = 6;
const FRIDAY = 5;

/**
 * January 2026 with Husleje 60.000,00 (share 12.000,00 per evening). Saturdays: 2026-01-03
 * (520 paying, contribution 52.300,00), 2026-01-17 (no guest counts) and 2026-01-24 (560
 * paying, contribution 2.200,00, full result −9.800,00). Fridays: 2026-01-02 and 2026-01-30
 * (600 paying).
 */
async function seedJanuary() {
  const by = manager.user.id;

  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by });
  await insertEvent(d02.id, { name: "Klubaften" });

  const d03 = await insertOpeningDay("2026-01-03", { createdBy: by });
  await insertEvent(d03.id, { name: "Klubaften" });
  await insertRevenue(d03.id, "entrance", 2242000, by);
  await insertRevenue(d03.id, "main_bar", 4469000, by);
  await insertRevenue(d03.id, "backyard", 0, by, "closed");
  await insertRevenue(d03.id, "wardrobe", 594000, by);
  await insertGuestCounts(d03.id, { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 }, by);
  await insertExpense(d03.id, { categoryName: "DJ-honorar", amountOre: 800000, userId: by });
  await insertExpense(d03.id, { categoryName: "Hotel", amountOre: 75000, userId: by });
  await insertExpense(d03.id, { categoryName: "Personale", amountOre: 1200000, userId: by });

  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by });
  await insertEvent(d17.id, { name: "Metalkoncert", type: "early_event" });
  await insertRevenue(d17.id, "entrance", 2452000, by);
  await insertRevenue(d17.id, "main_bar", 5142525, by);
  await insertRevenue(d17.id, "backyard", 1148500, by);
  await insertRevenue(d17.id, "wardrobe", 582000, by);

  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by });
  await insertEvent(d24.id, { name: "Klubaften" });
  await insertRevenue(d24.id, "entrance", 400000, by);
  await insertRevenue(d24.id, "main_bar", 650000, by);
  await insertRevenue(d24.id, "backyard", 0, by, "closed");
  await insertRevenue(d24.id, "wardrobe", 70000, by);
  await insertGuestCounts(d24.id, { paying: 560, guestList: 10, regularPlusOne: 5, companions: 2 }, by);
  await insertExpense(d24.id, { categoryName: "Personale", amountOre: 900000, userId: by });

  const d30 = await insertOpeningDay("2026-01-30", { createdBy: by });
  await insertEvent(d30.id, { name: "Klubaften" });
  await insertGuestCounts(d30.id, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 }, by);

  await insertFixedCost("2026-01-01", { amountOre: 6000000, userId: by });
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  await seedJanuary();
});

const send = (actor: Actor, method: string, path: string, body?: unknown) =>
  call(method, path, { cookie: actor.cookie, body });

/** Checks the status and returns the body. */
async function ok(response: Promise<ApiResponse>, status = 200): Promise<Json> {
  const res = await response;
  expect(res.status, `${status} expected: ${JSON.stringify(res.body)}`).toBe(status);
  return res.body;
}

const listGoals = (actor = manager) => send(actor, "GET", "/goals");
const replaceGoals = (goals: unknown, actor = manager) => send(actor, "PUT", "/goals", { goals });
const result = (date: string) => ok(send(manager, "GET", `/opening-days/${date}/result`));
const belowGoal = async (): Promise<Record<string, string[]>> => {
  const report = await ok(send(manager, "GET", `/reports/period?${JANUARY}`));
  return Object.fromEntries(report.days.map((d: Json) => [d.date, d.belowGoal]));
};

const saturdayGuests = (target: number) => ({ weekday: SATURDAY, metric: "paying_guests", target });

describe("replaceGoals and listGoals", () => {
  it("starts without goals, saves a list and lists it sorted by weekday and metric", async () => {
    expect(await ok(listGoals())).toEqual({ goals: [] });

    const saved = await ok(
      replaceGoals([
        { weekday: SATURDAY, metric: "full_result", target: 0 },
        { weekday: FRIDAY, metric: "paying_guests", target: 700 },
        saturdayGuests(550),
        { weekday: SATURDAY, metric: "contribution", target: 6000000 },
      ]),
    );
    const sorted = [
      { weekday: FRIDAY, metric: "paying_guests", target: 700 },
      saturdayGuests(550),
      { weekday: SATURDAY, metric: "contribution", target: 6000000 },
      { weekday: SATURDAY, metric: "full_result", target: 0 },
    ];
    expect(saved).toEqual({ goals: sorted });
    expect(await ok(listGoals())).toEqual({ goals: sorted });
  });

  it("a new list replaces the old one", async () => {
    await ok(replaceGoals([saturdayGuests(550), { weekday: FRIDAY, metric: "paying_guests", target: 700 }]));
    await ok(replaceGoals([saturdayGuests(500)]));

    expect(await ok(listGoals())).toEqual({ goals: [saturdayGuests(500)] });
    const marks = await belowGoal();
    expect(marks["2026-01-03"]).toEqual([]); // 520 ≥ 500
    expect(marks["2026-01-30"]).toEqual([]); // the Friday goal is gone
  });

  it("all 21 goals (7 weekdays × 3) can be saved", async () => {
    const all = [1, 2, 3, 4, 5, 6, 7].flatMap((weekday) =>
      ["paying_guests", "contribution", "full_result"].map((metric) => ({ weekday, metric, target: 100 })),
    );
    expect((await ok(replaceGoals(all))).goals).toHaveLength(21);
  });
});

describe("quickstart V11 step 3", () => {
  it("without goals no evening is marked (FR-032)", async () => {
    const marks = await belowGoal();
    expect(Object.values(marks).every((metrics) => metrics.length === 0)).toBe(true);
    expect((await result("2026-01-03")).goals).toEqual([]);
  });

  it("'lørdag, betalende gæster 550' marks 2026-01-03 (520 paying) as below the goal", async () => {
    await ok(replaceGoals([saturdayGuests(550)]));

    expect(await belowGoal()).toEqual({
      "2026-01-02": [], // Friday: no goal
      "2026-01-03": ["paying_guests"],
      "2026-01-17": [], // the guest counts are missing, so it cannot be below
      "2026-01-24": [], // 560 paying
      "2026-01-30": [],
    });
    expect((await result("2026-01-03")).goals).toEqual([
      { metric: "paying_guests", target: 550, actual: 520, isBelow: true },
    ]);
    expect((await result("2026-01-24")).goals).toEqual([
      { metric: "paying_guests", target: 550, actual: 560, isBelow: false },
    ]);
    expect((await result("2026-01-17")).goals).toEqual([
      { metric: "paying_guests", target: 550, actual: null, isBelow: false },
    ]);
    expect((await result("2026-01-30")).goals).toEqual([]);
  });

  it("an empty list removes all goals, so no evening is marked", async () => {
    await ok(replaceGoals([saturdayGuests(550)]));

    expect(await ok(replaceGoals([]))).toEqual({ goals: [] });
    expect(await ok(listGoals())).toEqual({ goals: [] });
    const marks = await belowGoal();
    expect(Object.values(marks).every((metrics) => metrics.length === 0)).toBe(true);
    expect((await result("2026-01-03")).goals).toEqual([]);
  });
});

describe("goals for contribution and full result", () => {
  it("compare with the evening's own figures, in the order paying guests, contribution, full result", async () => {
    await ok(
      replaceGoals([
        { weekday: SATURDAY, metric: "full_result", target: 0 },
        { weekday: SATURDAY, metric: "contribution", target: 6000000 },
        saturdayGuests(550),
        { weekday: FRIDAY, metric: "paying_guests", target: 700 },
      ]),
    );

    expect(await belowGoal()).toEqual({
      "2026-01-02": [], // no guest counts
      "2026-01-03": ["paying_guests", "contribution"], // 520 and 52.300,00
      "2026-01-17": [], // contribution 93.250,25 and full result 81.250,25
      "2026-01-24": ["contribution", "full_result"], // 2.200,00 and −9.800,00
      "2026-01-30": ["paying_guests"], // 600
    });
    expect((await result("2026-01-24")).goals).toEqual([
      { metric: "paying_guests", target: 550, actual: 560, isBelow: false },
      { metric: "contribution", target: 6000000, actual: 220000, isBelow: true },
      { metric: "full_result", target: 0, actual: -980000, isBelow: true },
    ]);
  });

  it("a goal that is met exactly is not below", async () => {
    await ok(replaceGoals([saturdayGuests(520), { weekday: SATURDAY, metric: "contribution", target: 5230000 }]));
    expect((await result("2026-01-03")).goals).toEqual([
      { metric: "paying_guests", target: 520, actual: 520, isBelow: false },
      { metric: "contribution", target: 5230000, actual: 5230000, isBelow: false },
    ]);
  });
});

describe("validation and access", () => {
  it("rejects invalid goals with 422 and keeps the saved ones", async () => {
    await ok(replaceGoals([saturdayGuests(550)]));

    for (const goals of [
      [{ weekday: 0, metric: "paying_guests", target: 1 }],
      [{ weekday: 8, metric: "paying_guests", target: 1 }],
      [{ weekday: "6", metric: "paying_guests", target: 1 }],
      [{ weekday: SATURDAY, metric: "bar_sales", target: 1 }],
      [{ weekday: SATURDAY, metric: "paying_guests", target: -1 }],
      [{ weekday: SATURDAY, metric: "paying_guests", target: 1.5 }],
      [{ weekday: SATURDAY, metric: "paying_guests" }],
      [{ weekday: SATURDAY, metric: "paying_guests", target: 1, note: "x" }],
      Array.from({ length: 22 }, (_, i) => ({ weekday: (i % 7) + 1, metric: "paying_guests", target: i })),
      "none",
    ]) {
      expect((await replaceGoals(goals)).status, JSON.stringify(goals)).toBe(422);
    }
    expect((await send(manager, "PUT", "/goals", {})).status).toBe(422);

    expect(await ok(listGoals())).toEqual({ goals: [saturdayGuests(550)] });
  });

  it("the same weekday and metric twice gives 422 with the place of the second", async () => {
    const res = await replaceGoals([saturdayGuests(500), { weekday: FRIDAY, metric: "contribution", target: 1 }, saturdayGuests(550)]);
    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual([{ path: "goals.2", message: "Lørdag har allerede et mål for betalende gæster." }]);
  });

  it("only the manager may read and change goals", async () => {
    for (const actor of [booker, shiftManager]) {
      expect((await listGoals(actor)).status).toBe(403);
      expect((await replaceGoals([saturdayGuests(550)], actor)).status).toBe(403);
    }
    expect(await ok(listGoals())).toEqual({ goals: [] });
  });

  it("each change is in the history: a new goal, a new target and a removed goal (FR-030)", async () => {
    await ok(replaceGoals([saturdayGuests(550)]));
    await ok(replaceGoals([saturdayGuests(550)])); // nothing changed
    await ok(replaceGoals([saturdayGuests(600)]));
    await ok(replaceGoals([]));

    const entries = await getDb().select().from(auditLog).where(eq(auditLog.entityType, "goal")).orderBy(asc(auditLog.id));
    expect(entries.map((e) => [e.action, e.field, e.oldValue, e.newValue])).toEqual([
      ["create", null, null, { weekday: SATURDAY, metric: "paying_guests", target: 550 }],
      ["update", "target", 550, 600],
      ["delete", null, { weekday: SATURDAY, metric: "paying_guests", target: 600 }, null],
    ]);
    expect(new Set(entries.map((e) => e.entityId)).size).toBe(1);
    expect(entries.every((e) => e.userId === manager.user.id)).toBe(true);
  });
});
