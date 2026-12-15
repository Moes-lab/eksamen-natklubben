import "server-only";
import { randomUUID } from "node:crypto";
import { addDays, isoWeekday, monthOf } from "@/lib/driftsdato";
import { hashPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/server/auth/password";
import { splitEvenly } from "@/server/services/calc/allocation";
import type { Db } from "./client";
import {
  cashCounts,
  djs,
  eventDjs,
  events,
  expenseCategories,
  expenses,
  fixedCosts,
  goals,
  guestCounts,
  nightReports,
  openingDays,
  organizers,
  revenues,
  users,
} from "./schema";
import type {
  DjOrigin,
  EventType,
  ExpenseGroup,
  RevenueSource,
  RevenueStatus,
  Role,
  SpecialCondition,
} from "./schema/enums";

// Demo data for presentations and manual testing: fictional crews, DJs and figures for
// about four months of opening days. It is OFF by default and must never run in
// production. It only inserts when opening_days is empty, so it cannot touch real data.
// Data is deterministic (seeded PRNG), so the same `today` always gives the same demo.

const PRNG_SEED = 20261207;
const MONTHS_BACK = 3;
const DAYS_AHEAD = 21;
/** Opening days before today - 2 are closed; the last days are planned and partly registered. */
const PARTIAL_WINDOW_DAYS = 2;
const OPENING_WEEKDAYS = [4, 5, 6]; // Thursday, Friday, Saturday
const KR = 100;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const DEMO_USERS: ReadonlyArray<{
  username: string;
  displayName: string;
  role: Role;
  isActive: boolean;
}> = [
  { username: "demo.manager", displayName: "Demo Manager", role: "manager", isActive: true },
  { username: "demo.shift", displayName: "Demo Shift Manager", role: "shift_manager", isActive: true },
  { username: "demo.booker", displayName: "Demo Booker", role: "booker", isActive: true },
  { username: "demo.inaktiv", displayName: "Demo Inaktiv", role: "booker", isActive: false },
];

const ORGANIZERS = ["Crew Nord", "Kollektiv Bas", "Studenterforeningen", "Natklub Booking"];

const DJS: ReadonlyArray<{ name: string; origin: DjOrigin }> = [
  { name: "Nattergal", origin: "local" },
  { name: "Static Selma", origin: "local" },
  { name: "Kassette Kaj", origin: "local" },
  { name: "Moll", origin: "local" },
  { name: "Berlin Bloom", origin: "international" },
  { name: "Lisbon Lux", origin: "international" },
  { name: "Atlas Echo", origin: "international" },
  { name: "Neon Marrow", origin: "international" },
];

const EXTRA_CATEGORIES: ReadonlyArray<{ name: string; group: ExpenseGroup }> = [
  { name: "Barvarer", group: "bar" },
  { name: "Vagter", group: "staff" },
  { name: "Rengøring", group: "other" },
  { name: "El og varme", group: "fixed" },
];

const GENRES = ["techno", "house", "hip hop", "disco", "drum & bass", "indie", "r&b", "garage"];

const NARRATIVES = [
  "Rolig start, men fuldt hus fra midnat. Stemningen på dansegulvet var god hele natten.",
  "Travlt i baren fra kl. 23. Køen til garderoben var lang, men gik hurtigt.",
  "Dejlig aften med et blandet publikum. DJ'en fik gæsterne til at blive til lukketid.",
  "Lidt stille til at begynde med, men det tog fart efter kl. 00.30. Alt forløb planmæssigt.",
  "Udsolgt til sidst. Dørene arbejdede godt sammen, og der var ingen uroligheder.",
  "God energi og et ungt publikum. Udebaren blev flittigt brugt i pauserne.",
];
const PROBLEMS = [
  "Lydanlægget knitrede kortvarigt i den ene højttaler.",
  "Kortterminalen i baren var nede i ca. 15 minutter.",
  "Der var langt til toilettet i spidsbelastningen.",
];
const DAMAGES = ["Ødelagt lås på et skab i garderoben.", "Knust glas ved indgangen."];
const FOLLOW_UPS = ["Lås til garderobeskab skal skiftes.", "Der skal bestilles flere pantkasser."];
const MOOD_COMMENTS = ["Meget positiv stemning.", "Lidt tung start, men god aften i sidste ende."];

// ---- Deterministic randomness

/** mulberry32: a tiny seeded PRNG, so the demo data is reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seed: number) {
  const next = mulberry32(seed);
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    int,
    chance: (p: number) => next() < p,
    pick: <T>(items: readonly T[]): T => items[int(0, items.length - 1)],
    /** Amount in øre between min and max kroner: mostly whole kroner, sometimes with øre. */
    kr: (minKr: number, maxKr: number, scale = 1) => {
      const whole = Math.round(int(minKr, maxKr) * scale);
      return whole * KR + (next() < 0.25 ? int(1, 99) : 0);
    },
  };
}
type Rng = ReturnType<typeof makeRng>;

// ---- Dates

/** First day of the month `months` before the month of `isoDate`. */
function monthsBack(isoDate: string, months: number): string {
  const y = Number(isoDate.slice(0, 4));
  const m = Number(isoDate.slice(5, 7)) - 1 - months;
  const date = new Date(Date.UTC(y, m, 1));
  return date.toISOString().slice(0, 10);
}

function openingDates(today: string): string[] {
  const dates: string[] = [];
  const end = addDays(today, DAYS_AHEAD);
  for (let d = monthsBack(today, MONTHS_BACK); d <= end; d = addDays(d, 1)) {
    if (OPENING_WEEKDAYS.includes(isoWeekday(d))) dates.push(d);
  }
  return dates;
}

/** About 05:30 Copenhagen time the morning after the evening (+01:00 is close enough). */
function closedAtFor(date: string): Date {
  return new Date(`${addDays(date, 1)}T05:30:00+01:00`);
}

const isWinter = (date: string) => ["12", "01", "02"].includes(date.slice(5, 7));

// ---- Reference data

async function ensureUsers(tx: Tx, password: string): Promise<Record<string, number>> {
  const existing = await tx.select({ id: users.id, username: users.username }).from(users);
  const ids: Record<string, number> = {};
  for (const u of existing) ids[u.username.toLowerCase()] = u.id;

  const missing = DEMO_USERS.filter((u) => ids[u.username] === undefined);
  if (missing.length > 0) {
    const passwordHash = await hashPassword(password);
    const inserted = await tx
      .insert(users)
      .values(missing.map((u) => ({ ...u, passwordHash, mustChangePassword: false })))
      .returning({ id: users.id, username: users.username });
    for (const u of inserted) ids[u.username.toLowerCase()] = u.id;
  }
  return ids;
}

async function ensureCategories(tx: Tx): Promise<Record<string, number>> {
  const load = async () => {
    const rows = await tx.select().from(expenseCategories);
    return new Map(rows.map((c) => [c.name.toLowerCase(), c.id]));
  };
  let byName = await load();
  const missing = EXTRA_CATEGORIES.filter((c) => !byName.has(c.name.toLowerCase()));
  if (missing.length > 0) {
    await tx.insert(expenseCategories).values(missing.map((c) => ({ ...c, isSystem: false })));
    byName = await load();
  }
  const ids: Record<string, number> = {};
  for (const name of ["DJ-honorar", "Fly", "Hotel", "Personale", "Vagter", "Barvarer", "Rengøring", "Husleje", "El og varme"]) {
    const id = byName.get(name.toLowerCase());
    if (id === undefined) throw new Error(`Missing expense category: ${name}`);
    ids[name] = id;
  }
  return ids;
}

type DjRef = { id: number; origin: DjOrigin };

// ---- Day plan

type Phase = "closed" | "partial" | "future";

type DayPlan = {
  date: string;
  weekday: number;
  phase: Phase;
  id: number;
  djs: DjRef[];
  entranceRevenueOre: number;
  mainBarOre: number;
};

type Money = { openingDayId: number; categoryId: number; amountOre: number; description?: string; djId?: number; allocationGroupId?: string };

function revenueRow(
  openingDayId: number,
  source: RevenueSource,
  status: RevenueStatus,
  amountOre: number | null,
  updatedBy: number,
  missingReason: string | null = null,
) {
  return { openingDayId, source, status, amountOre, missingReason, updatedBy };
}

/** Revenues for a fully registered evening (Thursday is about 40 % of Friday/Saturday). */
function buildRevenues(rng: Rng, plan: DayPlan, byId: number, index: number) {
  const scale = plan.weekday === 4 ? 0.4 : 1;
  const entrance = rng.kr(18000, 28000, scale);
  const mainBar = rng.kr(38000, 55000, scale);
  plan.entranceRevenueOre = entrance;
  plan.mainBarOre = mainBar;

  const rows = [
    revenueRow(plan.id, "entrance", "registered", entrance, byId),
    revenueRow(plan.id, "main_bar", "registered", mainBar, byId),
  ];
  if (isWinter(plan.date) && rng.chance(0.6)) {
    rows.push(revenueRow(plan.id, "backyard", "closed", 0, byId));
  } else {
    rows.push(revenueRow(plan.id, "backyard", "registered", rng.kr(5000, 12000, scale), byId));
  }
  if (index % 12 === 7) {
    rows.push(revenueRow(plan.id, "wardrobe", "missing", null, byId, "Kassen kunne ikke printe"));
  } else {
    rows.push(revenueRow(plan.id, "wardrobe", "registered", rng.kr(4000, 7000, scale), byId));
  }
  return rows;
}

function guestCountRow(rng: Rng, plan: DayPlan, price: number, byId: number) {
  const thursday = plan.weekday === 4;
  const noise = 0.9 + rng.int(0, 20) / 100;
  return {
    openingDayId: plan.id,
    paying: Math.max(1, Math.round((plan.entranceRevenueOre / price) * noise)),
    guestList: thursday ? rng.int(20, 35) : rng.int(30, 60),
    regularPlusOne: thursday ? rng.int(10, 18) : rng.int(15, 30),
    companions: thursday ? rng.int(5, 8) : rng.int(8, 15),
    updatedBy: byId,
  };
}

function nightReportRow(rng: Rng, openingDayId: number, byId: number) {
  const moods = [2, 3, 3, 4, 4, 4, 4, 5, 5];
  return {
    openingDayId,
    moodScore: rng.pick(moods),
    moodComment: rng.chance(0.4) ? rng.pick(MOOD_COMMENTS) : null,
    narrative: rng.pick(NARRATIVES),
    problems: rng.chance(0.25) ? rng.pick(PROBLEMS) : null,
    damages: rng.chance(0.1) ? rng.pick(DAMAGES) : null,
    followUpNotes: rng.chance(0.1) ? rng.pick(FOLLOW_UPS) : null,
    updatedBy: byId,
  };
}

function buildExpenses(
  rng: Rng,
  plan: DayPlan,
  index: number,
  cat: Record<string, number>,
): Money[] {
  const thursday = plan.weekday === 4;
  const rows: Money[] = [];
  const add = (category: string, amountOre: number, extra: Partial<Money> = {}) =>
    rows.push({ openingDayId: plan.id, categoryId: cat[category], amountOre, ...extra });

  // Every 8th evening has no staff expense, so its result stays provisional.
  if (index % 8 !== 5) add("Personale", thursday ? rng.kr(8000, 11000) : rng.kr(11000, 16000));

  const headliner = plan.djs[0];
  add("DJ-honorar", rng.kr(2000, 10000, thursday ? 0.6 : 1), { djId: headliner.id });
  if (headliner.origin === "international") {
    add("Fly", rng.kr(1200, 3500), { djId: headliner.id });
    add("Hotel", rng.kr(700, 1800), { djId: headliner.id });
  }
  add("Barvarer", Math.round((plan.mainBarOre * (25 + rng.int(0, 5))) / 100));
  if (rng.chance(0.2)) add("Vagter", rng.kr(1500, 3000));
  if (rng.chance(0.2)) add("Rengøring", rng.kr(800, 1500));
  return rows;
}

// ---- Main

/**
 * Inserts demo data when the database has no opening days. Returns `inserted: false`
 * (and touches nothing) otherwise. `today` is a YYYY-MM-DD driftsdato.
 */
export async function seedDemo(
  db: Db,
  opts: { today: string; password: string },
): Promise<{ inserted: boolean; openingDays: number }> {
  const { today, password } = opts;
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new Error(
      `Demo password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters long`,
    );
  }

  return db.transaction(async (tx) => {
    const existing = await tx.select({ id: openingDays.id }).from(openingDays).limit(1);
    if (existing.length > 0) return { inserted: false, openingDays: 0 };

    const rng = makeRng(PRNG_SEED);
    const userIds = await ensureUsers(tx, password);
    const manager = userIds["demo.manager"];
    const shift = userIds["demo.shift"];
    const booker = userIds["demo.booker"];
    const cat = await ensureCategories(tx);

    const organizerRows = await tx
      .insert(organizers)
      .values(ORGANIZERS.map((name) => ({ name })))
      .onConflictDoNothing()
      .returning();
    const djRows = await tx.insert(djs).values([...DJS]).onConflictDoNothing().returning();
    // Names may already exist (conflict skipped), so read them back by name.
    const allOrganizers = organizerRows.length === ORGANIZERS.length ? organizerRows : await tx.select().from(organizers);
    const allDjs: DjRef[] = (djRows.length === DJS.length ? djRows : await tx.select().from(djs)).map((d) => ({
      id: d.id,
      origin: d.origin ?? "local",
    }));

    // ---- Opening days
    const dates = openingDates(today);
    const partialFrom = addDays(today, -PARTIAL_WINDOW_DAYS);
    const phaseOf = (date: string): Phase =>
      date < partialFrom ? "closed" : date <= today ? "partial" : "future";

    let saturdayCount = 0;
    let privateEventDone = false;
    let holidayDone = false;
    const dayValues = dates.map((date) => {
      const weekday = isoWeekday(date);
      const phase = phaseOf(date);
      let specialCondition: SpecialCondition | null = null;
      let note: string | null = null;
      if (!holidayDone && phase === "closed" && date.slice(5, 7) >= "10") {
        specialCondition = "public_holiday";
        note = "Dagen før en helligdag";
        holidayDone = true;
      } else if (!privateEventDone && phase === "future" && weekday === 6) {
        specialCondition = "private_event";
        note = "Firmafest i den ene sal, normal åbning i baren";
        privateEventDone = true;
      }
      return {
        date,
        ageLimit: weekday === 4 ? 18 : 21,
        entrancePriceOre: phase === "future" && rng.chance(0.4) ? null : weekday === 4 ? 6000 : 8000,
        specialCondition,
        specialConditionNote: note,
        status: phase === "closed" ? ("closed" as const) : ("planned" as const),
        closedBy: phase === "closed" ? shift : null,
        closedAt: phase === "closed" ? closedAtFor(date) : null,
        createdBy: manager,
      };
    });
    const insertedDays = await tx.insert(openingDays).values(dayValues).returning();
    const idByDate = new Map(insertedDays.map((d) => [d.date, d.id]));

    // ---- Events and lineup
    const plans: DayPlan[] = [];
    for (const date of dates) {
      const weekday = isoWeekday(date);
      const plan: DayPlan = {
        date,
        weekday,
        phase: phaseOf(date),
        id: idByDate.get(date)!,
        djs: [],
        entranceRevenueOre: 0,
        mainBarOre: 0,
      };
      const genre = rng.pick(GENRES);
      const organizer = rng.pick(allOrganizers);
      const extra = weekday === 6 && ++saturdayCount % 5 === 0;
      const eventValues: Array<{
        openingDayId: number;
        name: string;
        type: EventType;
        genre: string | null;
        organizerId: number;
        position: number;
      }> = [];
      if (extra) {
        const concert = rng.chance(0.5);
        eventValues.push({
          openingDayId: plan.id,
          name: concert ? "Livekoncert i kælderen" : "Early event: Lounge",
          type: concert ? "concert" : "early_event",
          genre: concert ? "indie" : "disco",
          organizerId: rng.pick(allOrganizers).id,
          position: 0,
        });
      }
      eventValues.push({
        openingDayId: plan.id,
        name: `${genre[0].toUpperCase()}${genre.slice(1)}-nat`,
        type: "club_night",
        genre,
        organizerId: organizer.id,
        position: extra ? 1 : 0,
      });
      const inserted = await tx.insert(events).values(eventValues).returning();
      const clubNight = inserted.find((e) => e.type === "club_night")!;

      const count = rng.int(1, 3);
      const pool = [...allDjs];
      for (let i = 0; i < count; i++) plan.djs.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
      await tx
        .insert(eventDjs)
        .values(plan.djs.map((dj, position) => ({ eventId: clubNight.id, djId: dj.id, position })));
      plans.push(plan);
    }

    // ---- Registrations
    const revenueRows: Array<ReturnType<typeof revenueRow>> = [];
    const guestRows: Array<typeof guestCounts.$inferInsert> = [];
    const cashRows: Array<typeof cashCounts.$inferInsert> = [];
    const reportRows: Array<ReturnType<typeof nightReportRow>> = [];
    const expenseRows: Money[] = [];

    let closedIndex = 0;
    let partialIndex = 0;
    plans.forEach((plan, i) => {
      const price = plan.weekday === 4 ? 6000 : 8000;
      if (plan.phase === "closed") {
        revenueRows.push(...buildRevenues(rng, plan, shift, closedIndex));
        guestRows.push(guestCountRow(rng, plan, price, shift));
        cashRows.push({
          openingDayId: plan.id,
          differenceOre: rng.int(-200, 200) * KR + (rng.chance(0.3) ? rng.int(0, 99) : 0),
          floatStartOre: rng.kr(500, 900),
          cashTotalOre: rng.kr(600, 2000),
          updatedBy: shift,
        });
        reportRows.push(nightReportRow(rng, plan.id, shift));
        expenseRows.push(...buildExpenses(rng, plan, closedIndex, cat));
        closedIndex++;
      } else if (plan.phase === "partial") {
        // Partly registered, so "hvad mangler" has something to show.
        if (partialIndex % 2 === 0) {
          const rows = buildRevenues(rng, plan, shift, 0).slice(0, 2);
          revenueRows.push(...rows);
          guestRows.push({
            openingDayId: plan.id,
            paying: Math.round(plan.entranceRevenueOre / price),
            guestList: rng.int(20, 40),
            regularPlusOne: null,
            companions: null,
            updatedBy: shift,
          });
        }
        partialIndex++;
      } else if (i % 4 === 0) {
        // Advance booking of a headliner.
        expenseRows.push({
          openingDayId: plan.id,
          categoryId: cat["DJ-honorar"],
          amountOre: rng.kr(3000, 8000),
          description: "Aftalt honorar",
          djId: plan.djs[0].id,
        });
      }
    });

    // Two hotel expenses split over two consecutive opening days (allocation groups).
    const closedPlans = plans.filter((p) => p.phase === "closed");
    const pairs = closedPlans.filter((p, i) => closedPlans[i + 1] && closedPlans[i + 1].date === addDays(p.date, 1));
    for (const first of [pairs[2], pairs[8]]) {
      if (!first) continue;
      const second = closedPlans[closedPlans.indexOf(first) + 1];
      const total = rng.kr(1200, 2400);
      const allocationGroupId = randomUUID();
      const [a, b] = splitEvenly(total, 2);
      [
        [first, a],
        [second, b],
      ].forEach(([plan, amountOre]) =>
        expenseRows.push({
          openingDayId: (plan as DayPlan).id,
          categoryId: cat["Hotel"],
          amountOre: amountOre as number,
          description: "Hotel til weekendens gæste-DJ, fordelt på to aftener",
          allocationGroupId,
        }),
      );
    }

    // Artist expenses are entered by the booker, the rest by the manager.
    const artistCategoryIds = new Set([cat["DJ-honorar"], cat["Fly"], cat["Hotel"]]);

    // Bulk inserts, in chunks to stay far below the parameter limit.
    const chunked = async <T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) => {
      for (let i = 0; i < rows.length; i += 200) await insert(rows.slice(i, i + 200));
    };
    await chunked(revenueRows, (c) => tx.insert(revenues).values(c));
    await chunked(guestRows, (c) => tx.insert(guestCounts).values(c));
    await chunked(cashRows, (c) => tx.insert(cashCounts).values(c));
    await chunked(reportRows, (c) => tx.insert(nightReports).values(c));
    await chunked(expenseRows, (c) =>
      tx.insert(expenses).values(
        c.map((e) => ({
          ...e,
          description: e.description ?? null,
          djId: e.djId ?? null,
          allocationGroupId: e.allocationGroupId ?? null,
          createdBy: artistCategoryIds.has(e.categoryId) ? booker : manager,
          updatedBy: manager,
        })),
      ),
    );

    // ---- Fixed costs per month, up to today's month
    const fixedRows: Array<typeof fixedCosts.$inferInsert> = [];
    for (let m = monthOf(dates[0]); m <= monthOf(today); m = monthOf(addDays(m, 32))) {
      fixedRows.push({ month: m, categoryId: cat["Husleje"], amountOre: 60000 * KR, updatedBy: manager });
      fixedRows.push({
        month: m,
        categoryId: cat["El og varme"],
        amountOre: rng.kr(8000, 14000),
        note: isWinter(m) ? "Højere varmeforbrug om vinteren" : null,
        updatedBy: manager,
      });
    }
    await tx.insert(fixedCosts).values(fixedRows);

    // ---- Goals
    const goalTargets: Array<[number, "paying_guests" | "contribution" | "full_result", number]> = [
      [4, "paying_guests", 250],
      [5, "paying_guests", 550],
      [6, "paying_guests", 600],
      [4, "contribution", 15000 * KR],
      [5, "contribution", 40000 * KR],
      [6, "contribution", 45000 * KR],
      [4, "full_result", 0],
      [5, "full_result", 15000 * KR],
      [6, "full_result", 20000 * KR],
    ];
    await tx
      .insert(goals)
      .values(goalTargets.map(([weekday, metric, target]) => ({ weekday, metric, target, updatedBy: manager })));

    return { inserted: true, openingDays: dates.length };
  });
}
