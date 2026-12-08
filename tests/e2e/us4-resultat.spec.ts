// US4 (T095): quickstart V5 (the result of an evening) and V6 (the dashboard) in the
// browser. The numbers are put in through the API in this spec's own past month, with the
// same amounts as the five evenings of January 2026 in quickstart.md.
import { expect, test, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import {
  createOpeningDay,
  deleteExpensesOn,
  expenseCategoryId,
  loginAsManager,
  managerCredentials,
  openingDate,
  specMonth,
} from "./support/api";

// This spec owns its own past month (index 3 = April 2020); other specs use other indexes.
const MONTH = specMonth(3);
const YEAR_MONTH = MONTH.slice(0, 7);
const MONTH_END = `${YEAR_MONTH}-30`;
const FIRST = openingDate(MONTH, 2); // no revenues, half of the hotel
const SECOND = openingDate(MONTH, 3); // quickstart V5
const CONCERT = openingDate(MONTH, 17); // early event + club night, no guest counts
const LOSS = openingDate(MONTH, 24); // the loss day from V6
const LAST = openingDate(MONTH, 28); // wardrobe missing, guest counts

/** 2020-04-03 → 03.04.2020 (as the pages show dates) */
const shown = (iso: string) => iso.split("-").reverse().join(".");

type RevenueInput =
  | { status: "registered"; amountOre: number }
  | { status: "closed" }
  | { status: "missing"; missingReason: string };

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

async function addExpense(api: APIRequestContext, categoryId: number, amountOre: number, dates: string[]) {
  await ok(await api.post("/api/v1/expenses", { data: { categoryId, amountOre, dates } }), `Expense ${dates}`);
}

/** Creates the month's fixed cost, or sets the amount again if it is left from an earlier run. */
async function setFixedCost(api: APIRequestContext, categoryId: number, amountOre: number) {
  const created = await api.post("/api/v1/fixed-costs", { data: { month: YEAR_MONTH, categoryId, amountOre } });
  if (created.status() !== 409) return ok(created, "Creating the fixed cost");

  const month = await api.get("/api/v1/fixed-costs", { params: { month: YEAR_MONTH } });
  await ok(month, "Reading the fixed costs");
  const { items } = (await month.json()) as { items: { id: number; category: { id: number } }[] };
  const item = items.find((i) => i.category.id === categoryId);
  if (!item) throw new Error("The fixed cost exists but was not found");
  await ok(await api.patch(`/api/v1/fixed-costs/${item.id}`, { data: { amountOre } }), "Updating the fixed cost");
}

async function seedMonth() {
  const api = await loginAsManager();
  const clubNight = { name: "E2E Klubaften", type: "club_night" } as const;
  await createOpeningDay(api, { date: FIRST, events: [clubNight] });
  await createOpeningDay(api, { date: SECOND, events: [clubNight] });
  await createOpeningDay(api, { date: CONCERT, events: [{ name: "E2E Metalkoncert", type: "early_event" }, clubNight] });
  await createOpeningDay(api, { date: LOSS, events: [clubNight] });
  await createOpeningDay(api, { date: LAST, events: [clubNight] });
  for (const date of [FIRST, SECOND, CONCERT, LOSS, LAST]) await deleteExpensesOn(api, date);

  await putRevenues(api, SECOND, {
    entrance: registered(2242000),
    main_bar: registered(4469000),
    backyard: closed,
    wardrobe: registered(594000),
  });
  await putRevenues(api, CONCERT, {
    entrance: registered(2452000),
    main_bar: registered(5142525),
    backyard: registered(1148500),
    wardrobe: registered(582000),
  });
  await putRevenues(api, LOSS, {
    entrance: registered(400000),
    main_bar: registered(650000),
    backyard: closed,
    wardrobe: registered(70000),
  });
  await putRevenues(api, LAST, {
    entrance: registered(2605000),
    main_bar: registered(4450700),
    backyard: registered(722500),
    wardrobe: { status: "missing", missingReason: "Kassen kunne ikke printe" },
  });
  await ok(
    await api.put(`/api/v1/opening-days/${LAST}/guest-counts`, {
      data: { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 },
    }),
    "Guest counts",
  );

  const dj = await expenseCategoryId(api, "DJ-honorar");
  const hotel = await expenseCategoryId(api, "Hotel");
  const staff = await expenseCategoryId(api, "Personale");
  const rent = await expenseCategoryId(api, "Husleje");
  await addExpense(api, dj, 800000, [SECOND]);
  await addExpense(api, hotel, 150000, [FIRST, SECOND]);
  await addExpense(api, staff, 1200000, [SECOND]);
  await addExpense(api, staff, 900000, [LOSS]);
  await setFixedCost(api, rent, 6000000);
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

test.beforeAll(async () => {
  await seedMonth();
});

test("the manager sees the result of an evening side by side (V5)", async ({ page }) => {
  await logInAsManager(page);
  await page.goto(`/aftener/${SECOND}`);

  const panel = page.getByRole("region", { name: "Resultat" });
  await expect(panel.getByTestId("result-revenue")).toHaveText("73.050,00 kr.");
  await expect(panel.getByTestId("result-expenses")).toHaveText("20.750,00 kr.");
  await expect(panel.getByTestId("result-contribution")).toHaveText("52.300,00 kr.");
  await expect(panel.getByTestId("result-share")).toHaveText("12.000,00 kr.");
  await expect(panel.getByTestId("result-full")).toHaveText("40.300,00 kr.");
  await expect(panel.getByText("Foreløbigt resultat")).toHaveCount(0);

  // Every source and every category for itself; a closed source counts 0 kr.
  await expect(panel.getByRole("row", { name: /Udebar/ })).toContainText("0,00 kr.");
  await expect(panel.getByRole("row", { name: /Personale/ })).toContainText("12.000,00 kr.");
});

test("the dashboard shows KPI cards, the loss day and bar sales per guest (V6)", async ({ page }) => {
  await logInAsManager(page);
  await page.goto(`/dashboard?from=${MONTH}&to=${MONTH_END}`);

  await expect(page.getByTestId("kpi-opening-days")).toHaveText("5");
  await expect(page.getByTestId("kpi-revenue")).toHaveText("255.282,25 kr.");
  await expect(page.getByTestId("kpi-expenses")).toHaveText("30.500,00 kr.");
  await expect(page.getByTestId("kpi-contribution")).toHaveText("224.782,25 kr.");
  await expect(page.getByTestId("kpi-full-result")).toHaveText("164.782,25 kr.");
  await expect(page.getByTestId("kpi-loss-days")).toHaveText("1");

  const table = page.getByRole("table", { name: "Åbningsdage i perioden" });
  const row = (date: string) => table.getByRole("row").filter({ hasText: shown(date) });

  // The loss day is marked with text and an icon – not only with colour.
  await expect(row(LOSS).getByText("Tab", { exact: true })).toBeVisible();
  await expect(row(LOSS).getByTestId("loss-icon")).toBeVisible();
  await expect(row(SECOND).getByText("Tab", { exact: true })).toHaveCount(0);

  await expect(row(LAST).getByTestId("bar-per-guest")).toHaveText("76,64 kr.");
  await expect(row(CONCERT).getByTestId("bar-per-guest")).toHaveText("mangler");

  // The filter "Early event" leaves only the evening with the early event.
  await page.getByLabel("Eventtype").selectOption({ label: "Early event" });
  await expect(row(SECOND)).toHaveCount(0);
  await expect(row(CONCERT)).toBeVisible();
  await expect(page.getByTestId("kpi-opening-days")).toHaveText("1");
});
