// Performance check for SC-003 and NF-05 (T147, research R-15). One year of test data – 156
// opening days with revenues, guest counts and expenses – is created through the API of the
// running stack. Then the result of an opening day (getResult) and the period report for the
// year (getPeriodReport) are measured 10 times each. Every call must answer in under 2 seconds.
// The measurements are written to test-results/perf.json.
//
// Run against a running stack (docker compose up -d):  npm run perf
//   PERF_BASE_URL             default http://localhost:3000
//   PERF_MANAGER_USERNAME     default INITIAL_MANAGER_USERNAME or "manager"
//   PERF_MANAGER_PASSWORD     the manager's password (default: the password the E2E tests set)
//   INITIAL_MANAGER_PASSWORD  used once if the first password has not been changed yet; it is
//                             then changed to PERF_MANAGER_PASSWORD, as the system demands
// The variables may also stand in .env, the file docker compose and the E2E tests read.
// Variables already set win.
//
// The data lies in 2019 (Thursdays, Fridays and Saturdays), away from the quickstart's January
// 2026 and the E2E tests' months. The script can be run again: existing opening days, revenues,
// expenses and fixed costs are reused, not duplicated.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

if (existsSync(".env")) process.loadEnvFile(".env");

const BASE_URL = (process.env.PERF_BASE_URL ?? process.env.E2E_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const API = `${BASE_URL}/api/v1`;
const USERNAME = process.env.PERF_MANAGER_USERNAME ?? process.env.INITIAL_MANAGER_USERNAME ?? "manager";
const PASSWORD = process.env.PERF_MANAGER_PASSWORD ?? process.env.E2E_MANAGER_NEW_PASSWORD ?? "e2e-manager-password-1";
const INITIAL_PASSWORD = process.env.INITIAL_MANAGER_PASSWORD ?? "change-me-at-first-login";

const YEAR = 2019;
/** Thursday, Friday and Saturday (Date#getUTCDay): 3 × 52 = 156 opening days in 2019. */
const OPENING_WEEKDAYS = new Set([4, 5, 6]);
const EXPECTED_OPENING_DAYS = 156;
const SAMPLES = 10;
const LIMIT_MS = 2000;
const OUTPUT = resolve(__dirname, "../test-results/perf.json");

type Measurement = {
  path: string;
  samplesMs: number[];
  minMs: number;
  medianMs: number;
  maxMs: number;
  passed: boolean;
};

let sessionCookie = "";

function call(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${API}${path}`, {
    method,
    headers: {
      // The API's CSRF check wants the app's Origin on changing calls (research R-09).
      Origin: BASE_URL,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(sessionCookie ? { Cookie: sessionCookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Throws with the API's answer unless the call succeeded or gave one of the allowed statuses. */
async function expectOk(response: Response, what: string, allowed: number[] = []): Promise<Response> {
  if (response.ok || allowed.includes(response.status)) return response;
  throw new Error(`${what} failed: ${response.status} ${await response.text()}`);
}

/** Logs in and keeps the session cookie. Returns null when the password is wrong. */
async function login(password: string): Promise<{ mustChangePassword: boolean } | null> {
  const response = await call("POST", "/auth/login", { username: USERNAME, password });
  if (response.status === 401) return null;
  await expectOk(response, `Login as ${USERNAME}`);
  const cookie = response.headers.getSetCookie().find((c) => c.startsWith("session="));
  if (!cookie) throw new Error("The login gave no session cookie");
  sessionCookie = cookie.split(";")[0];
  return (await response.json()) as { mustChangePassword: boolean };
}

async function loginAsManager(): Promise<void> {
  const user = await login(PASSWORD);
  if (user && !user.mustChangePassword) return;

  // First run on a new stack: change the initial password, as the system demands.
  const initial = await login(INITIAL_PASSWORD);
  if (!initial) throw new Error(`Cannot log in as ${USERNAME}: set PERF_MANAGER_PASSWORD to the manager's password`);
  await expectOk(
    await call("POST", "/auth/password", { currentPassword: INITIAL_PASSWORD, newPassword: PASSWORD }),
    "Changing the initial password",
  );
  // A changed password ends the sessions, so log in again with the new one.
  if (!(await login(PASSWORD))) throw new Error("Login with the new password failed");
}

/** Every Thursday, Friday and Saturday in the year as YYYY-MM-DD. */
function openingDates(): string[] {
  const dates: string[] = [];
  for (let day = new Date(Date.UTC(YEAR, 0, 1)); day.getUTCFullYear() === YEAR; day.setUTCDate(day.getUTCDate() + 1)) {
    if (OPENING_WEEKDAYS.has(day.getUTCDay())) dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

/** A varying but repeatable amount in øre: base kroner plus 0–20 steps. */
function amountOre(index: number, baseKr: number, stepKr: number, salt: number): number {
  return (baseKr + ((index * 37 + salt * 11) % 21) * stepKr) * 100;
}

/** A varying but repeatable count: base plus 0–20 steps. */
function count(index: number, base: number, step: number, salt: number): number {
  return base + ((index * 37 + salt * 11) % 21) * step;
}

async function categoryIds(): Promise<{ dj: number; staff: number; rent: number }> {
  const response = await expectOk(await call("GET", "/expense-categories"), "Listing expense categories");
  const categories = (await response.json()) as { id: number; name: string }[];
  const id = (name: string) => {
    const category = categories.find((c) => c.name === name);
    if (!category) throw new Error(`The expense category ${name} is missing`);
    return category.id;
  };
  return { dj: id("DJ-honorar"), staff: id("Personale"), rent: id("Husleje") };
}

async function seedYear(dates: string[]): Promise<void> {
  const categories = await categoryIds();

  for (let month = 1; month <= 12; month++) {
    const yearMonth = `${YEAR}-${String(month).padStart(2, "0")}`;
    await expectOk(
      await call("POST", "/fixed-costs", { month: yearMonth, categoryId: categories.rent, amountOre: 6000000 }),
      `Fixed cost ${yearMonth}`,
      [409], // left from an earlier run
    );
  }

  for (const [i, date] of dates.entries()) {
    const thursday = new Date(`${date}T00:00:00Z`).getUTCDay() === 4;
    await expectOk(
      await call("POST", "/opening-days", { date, events: [{ name: "Perf Klubaften", type: "club_night" }] }),
      `Opening day ${date}`,
      [409], // left from an earlier run
    );

    const revenues = {
      entrance: { status: "registered", amountOre: amountOre(i, 15000, 750, 1) },
      main_bar: { status: "registered", amountOre: amountOre(i, 35000, 1000, 2) },
      backyard: thursday ? { status: "closed" } : { status: "registered", amountOre: amountOre(i, 5000, 350, 3) },
      wardrobe: { status: "registered", amountOre: amountOre(i, 3000, 175, 4) },
    };
    for (const [source, revenue] of Object.entries(revenues)) {
      await expectOk(await call("PUT", `/opening-days/${date}/revenues/${source}`, revenue), `Revenue ${source} ${date}`);
    }

    await expectOk(
      await call("PUT", `/opening-days/${date}/guest-counts`, {
        paying: count(i, 350, 15, 5),
        guestList: count(i, 20, 2, 6),
        regularPlusOne: count(i, 10, 1, 7),
        companions: count(i, 4, 1, 8),
      }),
      `Guest counts ${date}`,
    );

    const existing = await expectOk(await call("GET", `/opening-days/${date}/expenses`), `Expenses ${date}`);
    if (((await existing.json()) as { items: unknown[] }).items.length > 0) continue;
    for (const [categoryId, amount] of [
      [categories.dj, amountOre(i, 6000, 150, 9)],
      [categories.staff, amountOre(i, 8000, 250, 10)],
    ]) {
      await expectOk(
        await call("POST", "/expenses", { categoryId, amountOre: amount, dates: [date] }),
        `Expense ${date}`,
      );
    }
  }
}

/** One unmeasured warm-up call, then one measured call per path, each read to the end. */
async function measure(label: string, paths: string[]): Promise<Measurement> {
  await (await expectOk(await call("GET", paths[0]), `${label} (warm-up)`)).arrayBuffer();
  const samplesMs: number[] = [];
  for (const path of paths) {
    const start = performance.now();
    const response = await call("GET", path);
    await response.arrayBuffer();
    const ms = performance.now() - start;
    if (!response.ok) throw new Error(`${label} ${path} failed: ${response.status}`);
    samplesMs.push(Math.round(ms * 10) / 10);
  }
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const medianMs = sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
  const maxMs = sorted[sorted.length - 1];
  return {
    path: paths.length > 1 && paths[0] !== paths[1] ? paths[0].replace(/\d{4}-\d{2}-\d{2}/, "{date}") : paths[0],
    samplesMs,
    minMs: sorted[0],
    medianMs: Math.round(medianMs * 10) / 10,
    maxMs,
    passed: maxMs < LIMIT_MS,
  };
}

async function main(): Promise<void> {
  const dates = openingDates();
  if (dates.length !== EXPECTED_OPENING_DAYS) throw new Error(`Expected 156 opening days, got ${dates.length}`);

  console.log(`Performance check against ${BASE_URL}`);
  await loginAsManager();
  const seedStart = performance.now();
  await seedYear(dates);
  console.log(`Test data ready: ${dates.length} opening days in ${YEAR} (${Math.round((performance.now() - seedStart) / 1000)} s)`);

  const period = `/reports/period?from=${YEAR}-01-01&to=${YEAR}-12-31`;
  const check = (await (await expectOk(await call("GET", period), "Period report")).json()) as {
    totals: { openingDayCount: number };
  };
  if (check.totals.openingDayCount !== EXPECTED_OPENING_DAYS) {
    throw new Error(`The period report has ${check.totals.openingDayCount} opening days, expected 156`);
  }

  // Ten opening days spread over the year, from the first to the last.
  const resultDates = Array.from({ length: SAMPLES }, (_, i) => dates[Math.round((i * (dates.length - 1)) / (SAMPLES - 1))]);
  const getResult = await measure("getResult", resultDates.map((date) => `/opening-days/${date}/result`));
  const getPeriodReport = await measure("getPeriodReport", Array.from({ length: SAMPLES }, () => period));
  const passed = getResult.passed && getPeriodReport.passed;

  const report = {
    measuredAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    year: YEAR,
    openingDays: dates.length,
    samplesPerCall: SAMPLES,
    warmUpCalls: 1,
    limitMs: LIMIT_MS,
    getResult: { ...getResult, dates: resultDates },
    getPeriodReport,
    passed,
  };
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, `${JSON.stringify(report, null, 2)}\n`);

  for (const [name, m] of [
    ["getResult", getResult],
    ["getPeriodReport", getPeriodReport],
  ] as const) {
    console.log(`${name}: median ${m.medianMs} ms, max ${m.maxMs} ms (limit ${LIMIT_MS} ms) – ${m.passed ? "OK" : "TOO SLOW"}`);
  }
  console.log(`Wrote ${OUTPUT}`);
  if (!passed) {
    console.error(`SC-003 failed: a call took ${LIMIT_MS} ms or more`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
