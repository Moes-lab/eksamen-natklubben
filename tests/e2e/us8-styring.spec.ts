// US8 (T144, T145): quickstart V11 in the browser. The manager adds an expense category, uses it
// for the bar and sees the bar's result, can only hide the category once it is used, deletes an
// unused one, sets a goal for Saturdays that marks an evening on the dashboard, and exports the
// month as CSV. The evenings are put in through the API in this spec's own past month with the
// figures of 2026-01-03 and 2026-01-17 in quickstart.md.
import { readFile } from "node:fs/promises";
import { expect, test, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import {
  createOpeningDay,
  deleteExpensesOn,
  loginAsManager,
  managerCredentials,
  openingDate,
  specMonth,
} from "./support/api";

// This spec owns its own past month (index 7 = August 2020, where the 1st is a Saturday); other
// specs use other indexes.
const MONTH = specMonth(7);
const YEAR_MONTH = MONTH.slice(0, 7);
const MONTH_END = `${YEAR_MONTH}-31`;
const SATURDAY = openingDate(MONTH, 1); // as 2026-01-03: 520 paying guests, no bar expenses
const BAR_SATURDAY = openingDate(MONTH, 15); // as 2026-01-17: bar sales 62.910,25 kr., no guest counts
// Categories are shared by the whole stack: every name says which spec (and project) made it.
const CATEGORY_PREFIX = "V11 Varekøb bar";
const UNUSED_PREFIX = "V11 Ubrugt";

/** 2020-08-01 → 01.08.2020 (as the pages show dates) */
const shown = (iso: string) => iso.split("-").reverse().join(".");

type RevenueInput = { status: "registered"; amountOre: number } | { status: "closed" };
const registered = (amountOre: number): RevenueInput => ({ status: "registered", amountOre });
const closed: RevenueInput = { status: "closed" };

async function ok(response: APIResponse, what: string): Promise<void> {
  if (!response.ok()) throw new Error(`${what} failed: ${response.status()} ${await response.text()}`);
}

async function putRevenues(api: APIRequestContext, date: string, revenues: Record<string, RevenueInput>) {
  for (const [source, data] of Object.entries(revenues)) {
    await ok(await api.put(`/api/v1/opening-days/${date}/revenues/${source}`, { data }), `Revenue ${source} ${date}`);
  }
}

/**
 * No goals, no expenses on the spec's evenings and none of its categories: goals would mark other
 * specs' evenings, and a rerun starts from scratch.
 */
async function cleanUp(api: APIRequestContext) {
  await ok(await api.put("/api/v1/goals", { data: { goals: [] } }), "Removing the goals");
  for (const date of [SATURDAY, BAR_SATURDAY]) await deleteExpensesOn(api, date);
  const response = await api.get("/api/v1/expense-categories", { params: { includeHidden: true } });
  await ok(response, "Listing expense categories");
  const categories = (await response.json()) as { id: number; name: string }[];
  for (const category of categories) {
    if (!category.name.startsWith(CATEGORY_PREFIX) && !category.name.startsWith(UNUSED_PREFIX)) continue;
    const deleted = await api.delete(`/api/v1/expense-categories/${category.id}`);
    // 409: still used somewhere else; it stays hidden and does no harm.
    if (deleted.status() !== 409) await ok(deleted, `Deleting ${category.name}`);
  }
}

async function seed() {
  const api = await loginAsManager();
  const clubNight = { name: "V11 Klubaften", type: "club_night" } as const;
  await createOpeningDay(api, { date: SATURDAY, events: [clubNight] });
  await createOpeningDay(api, { date: BAR_SATURDAY, events: [clubNight] });
  await cleanUp(api);
  await putRevenues(api, SATURDAY, {
    entrance: registered(2242000),
    main_bar: registered(4469000),
    backyard: closed,
    wardrobe: registered(594000),
  });
  await putRevenues(api, BAR_SATURDAY, {
    entrance: registered(2452000),
    main_bar: registered(5142525),
    backyard: registered(1148500),
    wardrobe: registered(582000),
  });
  await ok(
    await api.put(`/api/v1/opening-days/${SATURDAY}/guest-counts`, {
      data: { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 },
    }),
    "Guest counts",
  );
  await api.dispose();
}

async function logInAsManager(page: Page) {
  const { username, password } = managerCredentials();
  await page.goto("/login");
  await page.getByLabel("Brugernavn").fill(username);
  await page.getByLabel("Adgangskode").fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

/** A CSV amount in kroner with a decimal comma ("166300,25", "-3500,00") → øre; "mangler" → null. */
function csvOre(cell: string): number | null {
  if (cell === "mangler") return null;
  const negative = cell.startsWith("-");
  const [kroner, ore] = cell.replace("-", "").split(",");
  const value = Number(kroner) * 100 + Number(ore);
  return negative ? -value : value;
}

test.beforeAll(async () => {
  await seed();
});

test.afterAll(async () => {
  const api = await loginAsManager();
  await cleanUp(api);
  await api.dispose();
});

test("a new category is used for the bar at once and can only be hidden once used (V11 steps 1–2)", async ({
  page,
}, testInfo) => {
  const category = `${CATEGORY_PREFIX} ${testInfo.project.name}`;
  const unused = `${UNUSED_PREFIX} ${testInfo.project.name}`;
  await logInAsManager(page);

  // Step 1: the category is created and offered for expenses at once.
  await page.goto("/indstillinger/kategorier");
  await page.getByLabel("Navn", { exact: true }).fill(category);
  await page.getByLabel("Gruppe").selectOption({ label: "Bar" });
  await page.getByRole("button", { name: "Opret kategori" }).click();
  const row = page.getByRole("region", { name: "Bar", exact: true }).getByRole("listitem", { name: category });
  await expect(row).toContainText("Ikke brugt – kan slettes");

  await page.goto(`/aftener/${BAR_SATURDAY}/udgifter`);
  await page.getByLabel("Kategori").selectOption({ label: category });
  await page.getByLabel("Beløb").fill("15.000,00");
  await page.getByRole("button", { name: "Gem udgift" }).click();
  await expect(page.getByTestId("expenses-total")).toHaveText("15.000,00 kr.");

  // The bar's result: 62.910,25 − 15.000,00. Without bar expenses it says they are missing.
  await page.goto(`/aftener/${BAR_SATURDAY}`);
  const panel = page.getByRole("region", { name: "Resultat" });
  await expect(panel.getByTestId("bar-expenses")).toHaveText("15.000,00 kr.");
  await expect(panel.getByTestId("bar-result")).toHaveText("47.910,25 kr.");
  await page.goto(`/aftener/${SATURDAY}`);
  await expect(page.getByRole("region", { name: "Resultat" }).getByTestId("bar-result-missing")).toContainText(
    "Barudgifter mangler",
  );

  // Step 2: a used category cannot be deleted, only hidden.
  await page.goto("/indstillinger/kategorier");
  await expect(row).toContainText("Brugt – kan kun skjules, ikke slettes");
  await expect(row.getByRole("button", { name: `Slet ${category}` })).toHaveCount(0);
  await row.getByRole("button", { name: `Skjul ${category}` }).click();
  await expect(row.getByText("Skjult", { exact: true })).toBeVisible();
  await expect(row).toContainText("Kan ikke vælges til nye udgifter");

  // Hidden: not offered for a new expense, but the evening still has its expense.
  await page.goto(`/aftener/${BAR_SATURDAY}/udgifter`);
  await expect(page.getByRole("region", { name: category })).toContainText("15.000,00 kr.");
  await expect(page.getByLabel("Kategori").locator("option", { hasText: category })).toHaveCount(0);

  // An unused category can be deleted.
  await page.goto("/indstillinger/kategorier");
  await page.getByLabel("Navn", { exact: true }).fill(unused);
  await page.getByLabel("Gruppe").selectOption({ label: "Øvrige" });
  await page.getByRole("button", { name: "Opret kategori" }).click();
  const unusedRow = page.getByRole("listitem", { name: unused });
  await unusedRow.getByRole("button", { name: `Slet ${unused}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kategori" }).click();
  await expect(unusedRow).toHaveCount(0);
});

test("a goal for Saturdays marks the evening below it, and without goals nothing is marked (V11 step 3)", async ({
  page,
}) => {
  await logInAsManager(page);
  await page.goto("/indstillinger/maal");
  await page.getByRole("group", { name: "Lørdag" }).getByLabel("Betalende gæster").fill("550");
  await page.getByRole("button", { name: "Gem mål" }).click();
  await expect(page.getByText("Målene er gemt.")).toBeVisible();

  await page.goto(`/dashboard?from=${MONTH}&to=${MONTH_END}`);
  const table = page.getByRole("table", { name: "Åbningsdage i perioden" });
  const tableRow = (date: string) => table.getByRole("row").filter({ hasText: shown(date) });
  await expect(tableRow(SATURDAY).getByTestId("below-goal")).toHaveText("Under mål (betalende gæster)");
  // No guest counts: a missing figure is never below the goal.
  await expect(tableRow(BAR_SATURDAY)).toBeVisible();
  await expect(tableRow(BAR_SATURDAY).getByTestId("below-goal")).toHaveCount(0);

  // The evening shows the goal for its weekday next to the actual figure.
  await page.goto(`/aftener/${SATURDAY}`);
  const goal = page.getByRole("region", { name: "Resultat" }).getByTestId("goal-paying_guests");
  await expect(goal).toContainText("520 · mål 550");
  await expect(goal).toContainText("Under mål");

  // All goals removed: no evening is marked.
  await page.goto("/indstillinger/maal");
  await expect(page.getByRole("group", { name: "Lørdag" }).getByLabel("Betalende gæster")).toHaveValue("550");
  await page.getByRole("button", { name: "Ryd alle felter" }).click();
  await page.getByRole("button", { name: "Gem mål" }).click();
  await expect(page.getByText("Alle mål er fjernet. Ingen aftener markeres.")).toBeVisible();
  await page.goto(`/dashboard?from=${MONTH}&to=${MONTH_END}`);
  await expect(tableRow(SATURDAY)).toBeVisible();
  await expect(table.getByTestId("below-goal")).toHaveCount(0);
});

test("the month is exported as CSV whose columns add up to the total line (V11 step 4)", async ({ page }) => {
  await logInAsManager(page);
  await page.goto(`/dashboard?from=${MONTH}&to=${MONTH_END}`);
  await expect(page.getByTestId("kpi-revenue")).toHaveText("166.300,25 kr.");
  await expect(page.getByLabel("Måned", { exact: true })).toHaveValue(YEAR_MONTH);

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Eksportér måned" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`natklubben-${YEAR_MONTH}.csv`);

  // UTF-8 with BOM, semicolons and CRLF, so Danish Excel opens it with æøå and decimal commas.
  const bytes = await readFile(await download.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const text = bytes.subarray(3).toString("utf8");
  expect(text.endsWith("\r\n")).toBe(true);
  const [header, ...lines] = text
    .slice(0, -2)
    .split("\r\n")
    .map((line) => line.split(";"));
  expect(header.slice(0, 8)).toEqual([
    "Dato",
    "Ugedag",
    "Events",
    "Entré",
    "Indebar",
    "Udebar",
    "Garderobe",
    "Omsætning i alt",
  ]);
  expect(header.slice(-4)).toEqual(["Aftenens udgifter", "Dækningsbidrag", "Andel faste udgifter", "Fuldt resultat"]);

  // One line per opening day and the total line, which matches the dashboard's totals.
  const days = lines.slice(0, -1);
  const total = lines[lines.length - 1];
  expect(days.map((cells) => cells[0])).toEqual([SATURDAY, BAR_SATURDAY]);
  expect(days[0].slice(0, 8)).toEqual([
    SATURDAY,
    "lørdag",
    "V11 Klubaften",
    "22420,00",
    "44690,00",
    "0,00",
    "5940,00",
    "73050,00",
  ]);
  expect(total.slice(0, 8)).toEqual([
    "I alt",
    "",
    "2 åbningsdage",
    "46940,00",
    "96115,25",
    "11485,00",
    "11760,00",
    "166300,25",
  ]);

  // Every amount column adds up to the total line (a missing total – no fixed costs – is skipped).
  for (let column = 3; column < header.length; column++) {
    const totalOre = csvOre(total[column]);
    if (totalOre === null) continue;
    const sum = days.reduce((acc, cells) => acc + (csvOre(cells[column]) ?? 0), 0);
    expect(sum, header[column]).toBe(totalOre);
  }
});
