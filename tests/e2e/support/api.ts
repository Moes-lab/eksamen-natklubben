// Test data for the E2E specs is created through the REST API of the running stack
// (research R-15). Every spec gets its own month in the past via `specMonth`, so specs
// do not share opening days.
import { request, type APIRequestContext, type APIResponse } from "@playwright/test";

export type Role = "manager" | "shift_manager" | "booker";

export const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

const MANAGER_USERNAME = process.env.E2E_MANAGER_USERNAME ?? process.env.INITIAL_MANAGER_USERNAME ?? "manager";
// The initial password from INITIAL_MANAGER_PASSWORD; it must be changed at first login.
const MANAGER_INITIAL_PASSWORD = process.env.E2E_MANAGER_PASSWORD ?? process.env.INITIAL_MANAGER_PASSWORD ?? "change-me-at-first-login";
const MANAGER_NEW_PASSWORD = process.env.E2E_MANAGER_NEW_PASSWORD ?? "e2e-manager-password-1";

export type TestUser = { username: string; password: string; role: Role };

async function expectOk(response: APIResponse, what: string): Promise<void> {
  if (!response.ok()) {
    throw new Error(`${what} failed: ${response.status()} ${await response.text()}`);
  }
}

/**
 * A new API context with its own cookie jar. Dispose it when done. It sends an Origin header
 * like a browser does: the CSRF check treats a request without a body (e.g. DELETE) as a form
 * post and refuses it without a matching Origin.
 */
export function newApi(): Promise<APIRequestContext> {
  return request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL).origin } });
}

/** Logs in; the session cookie is kept in the returned context. */
export async function loginAs(username: string, password: string): Promise<APIRequestContext> {
  const api = await newApi();
  const response = await api.post("/api/v1/auth/login", { data: { username, password } });
  if (!response.ok()) {
    const body = await response.text();
    await api.dispose();
    throw new Error(`Login as ${username} failed: ${response.status()} ${body}`);
  }
  return api;
}

/**
 * Logs in as the manager. The first time, the initial password is changed (the system
 * demands it); afterwards the new password is used.
 */
export async function loginAsManager(): Promise<APIRequestContext> {
  const retry = await newApi();
  const attempt = await retry.post("/api/v1/auth/login", {
    data: { username: MANAGER_USERNAME, password: MANAGER_NEW_PASSWORD },
  });
  if (attempt.ok()) return retry;
  await retry.dispose();

  const api = await loginAs(MANAGER_USERNAME, MANAGER_INITIAL_PASSWORD);
  await expectOk(
    await api.post("/api/v1/auth/password", {
      data: { currentPassword: MANAGER_INITIAL_PASSWORD, newPassword: MANAGER_NEW_PASSWORD },
    }),
    "Changing the manager password",
  );
  // Changing the password logs out the other sessions; log in again with the new one.
  await api.dispose();
  return loginAs(MANAGER_USERNAME, MANAGER_NEW_PASSWORD);
}

export function managerCredentials(): { username: string; password: string } {
  return { username: MANAGER_USERNAME, password: MANAGER_NEW_PASSWORD };
}

/** Creates a user. The user must change the password at first login. */
export async function createUser(
  manager: APIRequestContext,
  user: TestUser & { displayName?: string },
): Promise<void> {
  const response = await manager.post("/api/v1/users", {
    data: {
      username: user.username,
      displayName: user.displayName ?? null,
      role: user.role,
      initialPassword: user.password,
    },
  });
  // 409: the user is left over from an earlier run of the same spec.
  if (response.status() !== 409) await expectOk(response, `Creating user ${user.username}`);
}

/**
 * A user who has already chosen their own password, so a spec can log in through the
 * browser without the forced password change. Returns the password to log in with.
 */
export async function createReadyUser(
  manager: APIRequestContext,
  user: TestUser & { displayName?: string },
): Promise<string> {
  const finalPassword = `${user.password}-ny`;
  await createUser(manager, user);

  // Left over from an earlier run: the password is already changed.
  const rerun = await newApi();
  const again = await rerun.post("/api/v1/auth/login", {
    data: { username: user.username, password: finalPassword },
  });
  await rerun.dispose();
  if (again.ok()) return finalPassword;

  const api = await loginAs(user.username, user.password);
  await expectOk(
    await api.post("/api/v1/auth/password", {
      data: { currentPassword: user.password, newPassword: finalPassword },
    }),
    `Changing password for ${user.username}`,
  );
  await api.dispose();
  return finalPassword;
}

/**
 * The month (first day, YYYY-MM-01) a spec owns: index 0 is January 2020, 1 is February
 * 2020 and so on. Always in the past, so shift managers are in scope (date <= driftsdato).
 */
export function specMonth(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index > 70) {
    throw new RangeError(`Spec month index must be 0-70: ${index}`);
  }
  const year = 2020 + Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

/** A date in the spec's month, e.g. openingDate(specMonth(3), 14) -> "2020-04-14". */
export function openingDate(month: string, day: number): string {
  if (!Number.isInteger(day) || day < 1 || day > 28) {
    throw new RangeError(`Day must be 1-28: ${day}`);
  }
  return `${month.slice(0, 8)}${String(day).padStart(2, "0")}`;
}

export type OpeningDayInput = {
  date: string;
  ageLimit?: number;
  entrancePriceOre?: number | null;
  specialCondition?: "school_holiday" | "public_holiday" | "private_event" | "other" | null;
  events?: {
    name: string;
    type?: "club_night" | "early_event" | "concert" | "other";
    organizerId?: number | null;
    djIds?: number[];
  }[];
};

/** Creates an opening day (or accepts that it already exists from an earlier run). */
export async function createOpeningDay(
  api: APIRequestContext,
  input: OpeningDayInput,
): Promise<void> {
  const response = await api.post("/api/v1/opening-days", { data: input });
  if (response.status() !== 409) {
    await expectOk(response, `Creating opening day ${input.date}`);
  }
}

/** A DJ by name: created, or found if it is left over from an earlier run. Returns the id. */
export async function ensureDj(
  api: APIRequestContext,
  name: string,
  origin: "local" | "international" | null = null,
): Promise<number> {
  const created = await api.post("/api/v1/djs", { data: { name, origin } });
  if (created.status() !== 409) {
    await expectOk(created, `Creating DJ ${name}`);
    return ((await created.json()) as { id: number }).id;
  }
  const found = await api.get("/api/v1/djs", { params: { q: name } });
  await expectOk(found, `Finding DJ ${name}`);
  const dj = ((await found.json()) as { id: number; name: string }[]).find((d) => d.name === name);
  if (!dj) throw new Error(`DJ ${name} exists but was not found`);
  return dj.id;
}

/** An organizer by name: created, or found if it is left over from an earlier run. Returns the id. */
export async function ensureOrganizer(api: APIRequestContext, name: string): Promise<number> {
  const created = await api.post("/api/v1/organizers", { data: { name } });
  if (created.status() !== 409) {
    await expectOk(created, `Creating organizer ${name}`);
    return ((await created.json()) as { id: number }).id;
  }
  const found = await api.get("/api/v1/organizers", { params: { q: name } });
  await expectOk(found, `Finding organizer ${name}`);
  const organizer = ((await found.json()) as { id: number; name: string }[]).find((o) => o.name === name);
  if (!organizer) throw new Error(`Organizer ${name} exists but was not found`);
  return organizer.id;
}

/** The id of an expense category by name (manager: sees all groups). */
export async function expenseCategoryId(api: APIRequestContext, name: string): Promise<number> {
  const response = await api.get("/api/v1/expense-categories");
  await expectOk(response, "Listing expense categories");
  const category = ((await response.json()) as { id: number; name: string }[]).find((c) => c.name === name);
  if (!category) throw new Error(`Unknown expense category ${name}`);
  return category.id;
}

/** Deletes all expenses on a date (manager), so a rerun of a spec starts from scratch. */
export async function deleteExpensesOn(api: APIRequestContext, date: string): Promise<void> {
  const response = await api.get(`/api/v1/opening-days/${date}/expenses`);
  await expectOk(response, `Listing expenses on ${date}`);
  const { items } = (await response.json()) as { items: { id: number }[] };
  for (const item of items) {
    await expectOk(await api.delete(`/api/v1/expenses/${item.id}`), `Deleting expense ${item.id}`);
  }
}

/**
 * `count` dates in the same month that have no opening day yet (manager). For specs that close
 * evenings: closing cannot be undone, so a rerun – or the next Playwright project – needs dates
 * nobody has used. The months (YYYY-MM-01) are tried in order, days 1–28.
 */
export async function freeOpeningDates(
  api: APIRequestContext,
  months: readonly string[],
  count: number,
): Promise<string[]> {
  for (const month of months) {
    const response = await api.get("/api/v1/opening-days", {
      params: { from: openingDate(month, 1), to: openingDate(month, 28), limit: 200 },
    });
    await expectOk(response, `Listing opening days in ${month.slice(0, 7)}`);
    const taken = new Set(((await response.json()) as { items: { date: string }[] }).items.map((d) => d.date));
    const free = Array.from({ length: 28 }, (_, i) => openingDate(month, i + 1)).filter((d) => !taken.has(d));
    if (free.length >= count) return free.slice(0, count);
  }
  throw new Error(`No month in ${months.join(", ")} has ${count} free dates left`);
}

/** Reads an opening day, e.g. to check its status after a step in the browser. */
export async function getOpeningDay(api: APIRequestContext, date: string) {
  const response = await api.get(`/api/v1/opening-days/${date}`);
  await expectOk(response, `Reading opening day ${date}`);
  return (await response.json()) as { date: string; status: "planned" | "closed" };
}
