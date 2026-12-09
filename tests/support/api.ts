import { sql } from "drizzle-orm";
import { app } from "@/app/api/[[...route]]/_hono";
import { addDays, driftsdato } from "@/lib/driftsdato";
import { closeDb, getDb } from "@/server/db/client";
import {
  auditLog,
  cashCounts,
  djs,
  eventDjs,
  events,
  expenseCategories,
  expenses,
  fixedCosts,
  guestCounts,
  nightReports,
  openingDays,
  organizers,
  revenues,
  sessions,
  users,
} from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { hashPassword } from "@/server/auth/password";
import { userRepository, type Role } from "@/server/repositories/user.repository";

// Helpers shared by the integration and contract tests (task T024). They talk to the
// Hono app in-process and put fixtures straight into the database, so every story can be
// tested without the endpoints of the other stories.

export const TEST_PASSWORD = "test-password-123";

// Response bodies are untyped JSON in the tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export type CallOptions = { body?: unknown; cookie?: string; headers?: Record<string, string> };
export type ApiResponse<T = Json> = {
  status: number;
  headers: Headers;
  body: T;
  /** The raw Set-Cookie header, if any */
  setCookie: string | null;
};

/** Calls the API in-process. `path` is relative to /api/v1, e.g. "/auth/me". */
export async function call<T = Json>(
  method: string,
  path: string,
  { body, cookie, headers = {} }: CallOptions = {},
): Promise<ApiResponse<T>> {
  const h: Record<string, string> = { ...headers };
  if (method !== "GET") h.Origin = "http://localhost";
  if (body !== undefined) h["Content-Type"] = "application/json";
  if (cookie) h.Cookie = cookie;

  const res = await app.request(`http://localhost/api/v1${path}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const contentType = res.headers.get("content-type") ?? "";
  const parsed = text && contentType.includes("json") ? JSON.parse(text) : text || null;
  return { status: res.status, headers: res.headers, body: parsed, setCookie: res.headers.get("set-cookie") };
}

// ---- Users and login

const hashCache = new Map<string, Promise<string>>();
function cachedHash(password: string) {
  if (!hashCache.has(password)) hashCache.set(password, hashPassword(password));
  return hashCache.get(password)!;
}

let userCounter = 0;

/** Creates an active user directly in the database. */
export async function createUser(
  role: Role,
  options: { username?: string; password?: string; mustChangePassword?: boolean } = {},
) {
  const password = options.password ?? TEST_PASSWORD;
  const username = options.username ?? `${role.replace("_", "-")}-${++userCounter}`;
  const user = await userRepository.create({
    username,
    role,
    passwordHash: await cachedHash(password),
    mustChangePassword: options.mustChangePassword ?? false,
  });
  return { user, username, password };
}

/** Logs in through the API and returns the Cookie header value ("session=<token>"). */
export async function loginWith(username: string, password: string): Promise<string> {
  const res = await call("POST", "/auth/login", { body: { username, password } });
  if (res.status !== 200 || !res.setCookie) {
    throw new Error(`Login failed for ${username}: ${res.status}`);
  }
  return res.setCookie.split(";")[0];
}

/** Creates a user with the role and logs in. Returns the cookie and the user. */
export async function loginAs(role: Role) {
  const created = await createUser(role);
  const cookie = await loginWith(created.username, created.password);
  return { cookie, user: created.user };
}

// ---- Database

/** Empties all tables and seeds again. TRUNCATE, because the audit trigger rejects DELETE. */
export async function resetDb(): Promise<void> {
  const db = getDb();
  await db.execute(sql`
    TRUNCATE TABLE
      audit_log, sessions, event_djs, events, djs, organizers, revenues, guest_counts,
      cash_counts, night_reports, expenses, fixed_costs, opening_days, expense_categories, goals, users
    RESTART IDENTITY CASCADE
  `);
  await seed(db);
}

export { closeDb, getDb, auditLog, sessions, users, openingDays, events };

// ---- Dates relative to the driftsdato

export const pastDate = (n: number) => addDays(driftsdato(), -n);
export const futureDate = (n: number) => addDays(driftsdato(), n);

// ---- Fixtures (straight into the database)

type DayOptions = {
  createdBy: number;
  ageLimit?: number;
  entrancePriceOre?: number | null;
  status?: "planned" | "closed";
  specialCondition?: "school_holiday" | "public_holiday" | "private_event" | "other" | null;
};

export async function insertOpeningDay(date: string, o: DayOptions) {
  const closed = o.status === "closed";
  const [row] = await getDb()
    .insert(openingDays)
    .values({
      date,
      ageLimit: o.ageLimit ?? 18,
      entrancePriceOre: o.entrancePriceOre ?? null,
      specialCondition: o.specialCondition ?? null,
      status: o.status ?? "planned",
      closedAt: closed ? new Date() : null,
      closedBy: closed ? o.createdBy : null,
      createdBy: o.createdBy,
    })
    .returning();
  return row;
}

export async function insertEvent(
  openingDayId: number,
  o: { name?: string; type?: "club_night" | "early_event" | "concert" | "other"; organizerId?: number; djIds?: number[] } = {},
) {
  const db = getDb();
  const [event] = await db
    .insert(events)
    .values({ openingDayId, name: o.name ?? "Fredagsfest", type: o.type ?? "club_night", organizerId: o.organizerId })
    .returning();
  if (o.djIds?.length) {
    await db.insert(eventDjs).values(o.djIds.map((djId, position) => ({ eventId: event.id, djId, position })));
  }
  return event;
}

export async function insertOrganizer(name: string) {
  const [row] = await getDb().insert(organizers).values({ name }).returning();
  return row;
}

export async function insertDj(name: string, origin: "local" | "international" | null = null) {
  const [row] = await getDb().insert(djs).values({ name, origin }).returning();
  return row;
}

export async function insertRevenue(
  openingDayId: number,
  source: "entrance" | "main_bar" | "backyard" | "wardrobe",
  amountOre: number | null,
  updatedBy: number,
  status: "registered" | "closed" | "missing" = amountOre === null ? "missing" : "registered",
) {
  await getDb()
    .insert(revenues)
    .values({
      openingDayId,
      source,
      status,
      amountOre: status === "closed" ? 0 : amountOre,
      missingReason: status === "missing" ? "Ikke talt op" : null,
      updatedBy,
    });
}

export async function insertGuestCounts(
  openingDayId: number,
  counts: { paying?: number | null; guestList?: number | null; regularPlusOne?: number | null; companions?: number | null },
  updatedBy: number,
) {
  await getDb()
    .insert(guestCounts)
    .values({
      openingDayId,
      paying: counts.paying ?? null,
      guestList: counts.guestList ?? null,
      regularPlusOne: counts.regularPlusOne ?? null,
      companions: counts.companions ?? null,
      updatedBy,
    });
}

export async function insertCashCount(
  openingDayId: number,
  c: { differenceOre?: number | null; floatStartOre?: number | null; cashTotalOre?: number | null },
  updatedBy: number,
) {
  await getDb()
    .insert(cashCounts)
    .values({
      openingDayId,
      differenceOre: c.differenceOre ?? null,
      floatStartOre: c.floatStartOre ?? null,
      cashTotalOre: c.cashTotalOre ?? null,
      updatedBy,
    });
}

export async function insertNightReport(
  openingDayId: number,
  r: { moodScore?: number | null; narrative?: string | null; problems?: string | null },
  updatedBy: number,
) {
  await getDb()
    .insert(nightReports)
    .values({
      openingDayId,
      moodScore: r.moodScore ?? null,
      narrative: r.narrative ?? null,
      problems: r.problems ?? null,
      updatedBy,
    });
}

/** The id of a seeded expense category by name, e.g. "DJ-honorar". */
export async function categoryId(name: string): Promise<number> {
  const rows = await getDb().select().from(expenseCategories);
  const found = rows.find((c) => c.name === name);
  if (!found) throw new Error(`Unknown category ${name}`);
  return found.id;
}

export async function insertExpense(
  openingDayId: number,
  o: { categoryName?: string; amountOre: number; description?: string; djId?: number; userId: number },
) {
  const [row] = await getDb()
    .insert(expenses)
    .values({
      openingDayId,
      categoryId: await categoryId(o.categoryName ?? "DJ-honorar"),
      amountOre: o.amountOre,
      description: o.description ?? null,
      djId: o.djId ?? null,
      createdBy: o.userId,
      updatedBy: o.userId,
    })
    .returning();
  return row;
}

export async function insertFixedCost(
  month: string,
  o: { categoryName?: string; amountOre: number; userId: number },
) {
  const [row] = await getDb()
    .insert(fixedCosts)
    .values({
      month,
      categoryId: await categoryId(o.categoryName ?? "Husleje"),
      amountOre: o.amountOre,
      updatedBy: o.userId,
    })
    .returning();
  return row;
}
