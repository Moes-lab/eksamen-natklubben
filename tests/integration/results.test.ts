import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  call,
  categoryId,
  getDb,
  insertDj,
  insertEvent,
  insertExpense,
  insertFixedCost,
  insertGuestCounts,
  insertOpeningDay,
  insertOrganizer,
  insertRevenue,
  loginAs,
  openingDays,
  resetDb,
  type Json,
} from "../support/api";

// US4 (T092): the result of an evening and the period report with the numbers from
// quickstart V5–V6 (US-01, US-02, US-03, US-11, FR-018–FR-022, FR-037).

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;
let crewA: { id: number };
let crewB: { id: number };

const JANUARY = "from=2026-01-01&to=2026-01-31";
const JANUARY_DATES = ["2026-01-02", "2026-01-03", "2026-01-17", "2026-01-24", "2026-01-30"];

/** The five evenings of January 2026 after V6, with Husleje 60.000,00 for the month. */
async function seedJanuary() {
  const by = manager.user.id;
  const a = await insertOrganizer("Crew A");
  const b = await insertOrganizer("Crew B");
  const alfa = await insertDj("DJ Alfa", "local");
  const beta = await insertDj("DJ Beta", "international");

  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by });
  await insertEvent(d02.id, { name: "Klubaften", type: "club_night", organizerId: a.id });
  await insertExpense(d02.id, { categoryName: "Hotel", amountOre: 75000, userId: by });

  const d03 = await insertOpeningDay("2026-01-03", { createdBy: by });
  await insertEvent(d03.id, { name: "Klubaften", type: "club_night", organizerId: a.id, djIds: [alfa.id] });
  await insertRevenue(d03.id, "entrance", 2242000, by);
  await insertRevenue(d03.id, "main_bar", 4469000, by);
  await insertRevenue(d03.id, "backyard", 0, by, "closed");
  await insertRevenue(d03.id, "wardrobe", 594000, by);
  await insertExpense(d03.id, { categoryName: "DJ-honorar", amountOre: 800000, djId: alfa.id, userId: by });
  await insertExpense(d03.id, { categoryName: "Hotel", amountOre: 75000, userId: by });
  await insertExpense(d03.id, { categoryName: "Personale", amountOre: 1200000, userId: by });

  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by });
  await insertEvent(d17.id, { name: "Metalkoncert", type: "early_event", organizerId: b.id, djIds: [beta.id] });
  await insertEvent(d17.id, { name: "Klubaften", type: "club_night", organizerId: b.id, djIds: [beta.id] });
  await insertRevenue(d17.id, "entrance", 2452000, by);
  await insertRevenue(d17.id, "main_bar", 5142525, by);
  await insertRevenue(d17.id, "backyard", 1148500, by);
  await insertRevenue(d17.id, "wardrobe", 582000, by);

  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by });
  await insertEvent(d24.id, { name: "Klubaften", type: "club_night", organizerId: b.id });
  await insertRevenue(d24.id, "entrance", 400000, by);
  await insertRevenue(d24.id, "main_bar", 650000, by);
  await insertRevenue(d24.id, "backyard", 0, by, "closed");
  await insertRevenue(d24.id, "wardrobe", 70000, by);
  await insertExpense(d24.id, { categoryName: "Personale", amountOre: 900000, userId: by });

  const d30 = await insertOpeningDay("2026-01-30", { createdBy: by });
  await insertEvent(d30.id, { name: "Klubaften", type: "club_night", organizerId: a.id, djIds: [alfa.id] });
  await insertRevenue(d30.id, "entrance", 2605000, by);
  await insertRevenue(d30.id, "main_bar", 4450700, by);
  await insertRevenue(d30.id, "backyard", 722500, by);
  await insertRevenue(d30.id, "wardrobe", null, by);
  await insertGuestCounts(d30.id, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 }, by);

  await insertFixedCost("2026-01-01", { amountOre: 6000000, userId: by });
  return { crewA: a, crewB: b };
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  ({ crewA, crewB } = await seedJanuary());
});

const result = (date: string, actor: Actor = manager) =>
  call("GET", `/opening-days/${date}/result`, { cookie: actor.cookie });
const report = (query: string, actor: Actor = manager) =>
  call("GET", `/reports/period?${query}`, { cookie: actor.cookie });
const datesOf = (body: Json): string[] => body.days.map((d: Json) => d.date);
const byDate = (body: Json): Record<string, Json> => Object.fromEntries(body.days.map((d: Json) => [d.date, d]));

const sumRevenueLines = (body: Json): number =>
  body.revenues.reduce((sum: number, line: Json) => sum + (line.amountOre ?? 0), 0);
const sumCategories = (body: Json): number =>
  body.expensesByCategory.reduce((sum: number, e: Json) => sum + e.amountOre, 0);

describe("getResult (quickstart V5)", () => {
  it("2026-01-03 shows revenue, expenses, contribution, share and full result side by side", async () => {
    const res = await result("2026-01-03");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      date: "2026-01-03",
      weekday: 6,
      status: "planned",
      isProvisional: false,
      missing: [],
      revenueTotalOre: 7305000,
      nightExpensesTotalOre: 2075000,
      contributionOre: 5230000,
      fixedCostShareOre: 1200000,
      fullResultOre: 4030000,
      isLoss: false,
      payingGuests: null,
      totalGuests: null,
      goals: [],
    });
    expect(res.body.revenues).toEqual([
      { source: "entrance", status: "registered", amountOre: 2242000 },
      { source: "main_bar", status: "registered", amountOre: 4469000 },
      { source: "backyard", status: "closed", amountOre: 0 },
      { source: "wardrobe", status: "registered", amountOre: 594000 },
    ]);
    expect(res.body.expensesByCategory).toEqual([
      { category: { id: expect.any(Number), name: "DJ-honorar", group: "artist" }, amountOre: 800000 },
      { category: { id: expect.any(Number), name: "Hotel", group: "artist" }, amountOre: 75000 },
      { category: { id: expect.any(Number), name: "Personale", group: "staff" }, amountOre: 1200000 },
    ]);
  });

  it("the line items add up exactly to the contribution and the full result on every evening", async () => {
    for (const date of JANUARY_DATES) {
      const { body } = await result(date);
      expect(sumCategories(body)).toBe(body.nightExpensesTotalOre);
      if (body.revenueTotalOre === null) continue;
      const contribution = sumRevenueLines(body) - sumCategories(body);
      expect(sumRevenueLines(body)).toBe(body.revenueTotalOre);
      expect(contribution).toBe(body.contributionOre);
      expect(contribution - body.fixedCostShareOre).toBe(body.fullResultOre);
    }
  });

  it("missing figures make the result provisional and are listed (2026-01-30)", async () => {
    const { body } = await result("2026-01-30");

    expect(body.isProvisional).toBe(true);
    expect(body.revenueTotalOre).toBe(7778200);
    expect(body.missing.map((m: Json) => m.code)).toEqual(["revenue_missing", "no_staff_expense"]);
    expect(body.missing[0]).toMatchObject({ source: "wardrobe", blocksClosing: false });
    expect(body.revenues[3]).toEqual({ source: "wardrobe", status: "missing", amountOre: null });
    expect(body.payingGuests).toBe(600);
    expect(body.totalGuests).toBe(675);
    expect(body.bar).toEqual({
      mainBarOre: 4450700,
      backyardOre: 722500,
      barSalesOre: 5173200,
      perPayingGuestOre: 8622,
      perGuestOre: 7664,
      barExpensesOre: null,
      barResultOre: null,
    });
  });

  it("an evening without revenues shows 'mangler', never 0 (2026-01-02)", async () => {
    const { body } = await result("2026-01-02");

    expect(body).toMatchObject({
      weekday: 5,
      isProvisional: true,
      revenueTotalOre: null,
      nightExpensesTotalOre: 75000,
      contributionOre: null,
      fixedCostShareOre: 1200000,
      fullResultOre: null,
      isLoss: false,
    });
    expect(body.revenues.map((r: Json) => [r.status, r.amountOre])).toEqual([
      ["not_registered", null],
      ["not_registered", null],
      ["not_registered", null],
      ["not_registered", null],
    ]);
    expect(body.bar.barSalesOre).toBeNull();
    expect(body.missing.filter((m: Json) => m.code === "revenue_not_registered")).toHaveLength(4);
  });

  it("2026-01-24 is a loss: contribution 2.200,00 and full result −9.800,00", async () => {
    const { body } = await result("2026-01-24");
    expect(body).toMatchObject({ contributionOre: 220000, fullResultOre: -980000, isLoss: true });
  });

  it("a later expense or correction changes the result at the next call", async () => {
    expect((await result("2026-01-03")).body.fullResultOre).toBe(4030000);

    const created = await call("POST", "/expenses", {
      cookie: manager.cookie,
      body: { categoryId: await categoryId("Øvrige"), amountOre: 100000, dates: ["2026-01-03"] },
    });
    expect(created.status).toBe(201);
    expect((await result("2026-01-03")).body).toMatchObject({
      nightExpensesTotalOre: 2175000,
      contributionOre: 5130000,
      fullResultOre: 3930000,
    });
    expect((await report(JANUARY)).body.totals.nightExpensesOre).toBe(3150000);

    const corrected = await call("PUT", "/opening-days/2026-01-03/revenues/wardrobe", {
      cookie: manager.cookie,
      body: { status: "registered", amountOre: 694000 },
    });
    expect(corrected.status).toBe(200);
    expect((await result("2026-01-03")).body).toMatchObject({
      revenueTotalOre: 7405000,
      contributionOre: 5230000,
      fullResultOre: 4030000,
    });
  });

  it("gives 404 for a date without an opening day", async () => {
    expect((await result("2026-01-05")).status).toBe(404);
  });
});

describe("getPeriodReport (quickstart V6)", () => {
  it("lists every opening day oldest first with the period totals", async () => {
    const res = await report(JANUARY);

    expect(res.status).toBe(200);
    expect(res.body.from).toBe("2026-01-01");
    expect(res.body.to).toBe("2026-01-31");
    expect(datesOf(res.body)).toEqual(JANUARY_DATES);
    expect(res.body.totals).toEqual({
      openingDayCount: 5,
      provisionalDayCount: 3,
      lossDayCount: 1,
      entranceOre: 7699000,
      barOre: 16583225,
      wardrobeOre: 1246000,
      revenueTotalOre: 25528225,
      nightExpensesOre: 3050000,
      fixedCostShareOre: 6000000,
      contributionOre: 22478225,
      fullResultOre: 16478225,
      payingGuests: 600,
      totalGuests: 675,
      barPerPayingGuestOre: 8622,
      barPerGuestOre: 7664,
    });
  });

  it("the totals add up exactly", async () => {
    const { totals: t } = (await report(JANUARY)).body;
    expect(t.entranceOre + t.barOre + t.wardrobeOre).toBe(t.revenueTotalOre);
    expect(t.revenueTotalOre - t.nightExpensesOre).toBe(t.contributionOre);
    expect(t.contributionOre - t.fixedCostShareOre).toBe(t.fullResultOre);
  });

  it("each day has date, weekday, events, result and is marked as loss", async () => {
    const days = byDate((await report(JANUARY)).body);

    expect(days["2026-01-02"]).toMatchObject({
      weekday: 5,
      isProvisional: true,
      revenueTotalOre: null,
      nightExpensesOre: 75000,
      fixedCostShareOre: 1200000,
      contributionOre: null,
      fullResultOre: null,
      isLoss: false,
    });
    expect(days["2026-01-03"]).toMatchObject({
      weekday: 6,
      specialCondition: null,
      isProvisional: false,
      entranceOre: 2242000,
      barOre: 4469000,
      wardrobeOre: 594000,
      revenueTotalOre: 7305000,
      nightExpensesOre: 2075000,
      contributionOre: 5230000,
      fullResultOre: 4030000,
      isLoss: false,
      belowGoal: [],
    });
    expect(days["2026-01-03"].events).toEqual([
      { id: expect.any(Number), name: "Klubaften", type: "club_night", organizer: { id: crewA.id, name: "Crew A" } },
    ]);
    expect(days["2026-01-17"].events.map((e: Json) => [e.name, e.type])).toEqual([
      ["Metalkoncert", "early_event"],
      ["Klubaften", "club_night"],
    ]);
    expect(days["2026-01-24"]).toMatchObject({ contributionOre: 220000, fullResultOre: -980000, isLoss: true });
  });

  it("shows bar sales and bar sales per guest evening by evening (US4 scenario 7)", async () => {
    const days = byDate((await report(JANUARY)).body);

    expect(days["2026-01-30"]).toMatchObject({
      barOre: 5173200,
      barPerPayingGuestOre: 8622,
      barPerGuestOre: 7664,
      payingGuests: 600,
      totalGuests: 675,
    });
    expect(days["2026-01-17"]).toMatchObject({
      barOre: 6291025,
      barPerPayingGuestOre: null,
      barPerGuestOre: null,
      totalGuests: null,
    });
  });

  it("a period without opening days gives an empty list and zero totals", async () => {
    const { body } = await report("from=2026-03-01&to=2026-03-31");
    expect(body.days).toEqual([]);
    expect(body.totals).toMatchObject({ openingDayCount: 0, revenueTotalOre: 0, fullResultOre: 0, barPerGuestOre: null });
  });

  describe("filters", () => {
    it("eventType early_event shows only 2026-01-17 with the share of the whole month", async () => {
      const { body } = await report(`${JANUARY}&eventType=early_event`);
      expect(datesOf(body)).toEqual(["2026-01-17"]);
      expect(body.days[0].fixedCostShareOre).toBe(1200000);
      expect(body.totals).toMatchObject({ openingDayCount: 1, revenueTotalOre: 9325025, fixedCostShareOre: 1200000 });
    });

    it("organizerId Crew A shows 2026-01-02, 2026-01-03 and 2026-01-30", async () => {
      const { body } = await report(`${JANUARY}&organizerId=${crewA.id}`);
      expect(datesOf(body)).toEqual(["2026-01-02", "2026-01-03", "2026-01-30"]);
    });

    it("q matches part of an event name regardless of case, and % is matched literally", async () => {
      expect(datesOf((await report(`${JANUARY}&q=METAL`)).body)).toEqual(["2026-01-17"]);
      expect(datesOf((await report(`${JANUARY}&q=klub`)).body)).toEqual(JANUARY_DATES);
      expect(datesOf((await report(`${JANUARY}&q=%25`)).body)).toEqual([]);
    });

    it("excludeSpecial leaves out evenings with special conditions", async () => {
      await getDb()
        .update(openingDays)
        .set({ specialCondition: "school_holiday" })
        .where(eq(openingDays.date, "2026-01-17"));

      expect(byDate((await report(JANUARY)).body)["2026-01-17"].specialCondition).toBe("school_holiday");
      expect(datesOf((await report(`${JANUARY}&excludeSpecial=false`)).body)).toEqual(JANUARY_DATES);
      expect(datesOf((await report(`${JANUARY}&excludeSpecial=true`)).body)).toEqual([
        "2026-01-02",
        "2026-01-03",
        "2026-01-24",
        "2026-01-30",
      ]);
    });

    it("filters can be combined", async () => {
      const { body } = await report(`${JANUARY}&eventType=club_night&organizerId=${crewB.id}`);
      expect(datesOf(body)).toEqual(["2026-01-17", "2026-01-24"]);
    });
  });

  describe("validation", () => {
    it("a period over 366 days gives 422; exactly 366 days is allowed", async () => {
      const tooLong = await report("from=2025-01-01&to=2026-01-02");
      expect(tooLong.status).toBe(422);
      expect(tooLong.body.errors).toEqual([{ path: "to", message: "Perioden må højst være 366 dage." }]);
      expect((await report("from=2025-01-02&to=2026-01-02")).status).toBe(200);
    });

    it("to before from gives 422", async () => {
      const res = await report("from=2026-01-31&to=2026-01-01");
      expect(res.status).toBe(422);
      expect(res.body.errors[0].path).toBe("to");
    });

    it("from and to are required and must be dates", async () => {
      expect((await report("from=2026-01-01")).status).toBe(422);
      expect((await report("from=2026-01-01&to=31-01-2026")).status).toBe(422);
      expect((await report(`${JANUARY}&eventType=party`)).status).toBe(422);
    });
  });
});

describe("access", () => {
  it("shift manager and booker get 403 for result and period report", async () => {
    for (const actor of [shiftManager, booker]) {
      expect((await result("2026-01-03", actor)).status).toBe(403);
      expect((await report(JANUARY, actor)).status).toBe(403);
    }
  });

  it("without login the answer is 401", async () => {
    expect((await call("GET", "/opening-days/2026-01-03/result")).status).toBe(401);
    expect((await call("GET", `/reports/period?${JANUARY}`)).status).toBe(401);
  });
});
