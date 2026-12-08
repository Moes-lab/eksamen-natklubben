// US3 (T086): quickstart V5 steps 1-4 in the browser. The booker registers a DJ fee and a
// hotel split on two evenings, cannot choose Personale, and the manager registers Personale.
import { expect, test, type Page } from "@playwright/test";
import {
  createOpeningDay,
  createReadyUser,
  deleteExpensesOn,
  ensureDj,
  expenseCategoryId,
  loginAs,
  loginAsManager,
  managerCredentials,
  openingDate,
  specMonth,
} from "./support/api";

// This spec owns its own past month (index 2); other specs use other indexes.
const MONTH = specMonth(2);
const FIRST = openingDate(MONTH, 2);
const SECOND = openingDate(MONTH, 3);
const BOOKER = { username: "e2e-us3-booker", password: "e2e-us3-password-1", role: "booker" } as const;
const DJ_NAME = "E2E DJ Alfa";

/** 2020-03-02 → 02.03.2020 (as the page shows dates) */
const shown = (iso: string) => iso.split("-").reverse().join(".");

async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Brugernavn").fill(username);
  await page.getByLabel("Adgangskode").fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

function expenseForm(page: Page) {
  return page.getByRole("form", { name: "Registrér udgift" });
}

test("booker registers artist expenses and the manager registers staff (V5 steps 1-4)", async ({
  page,
  browser,
}) => {
  const manager = await loginAsManager();
  for (const date of [FIRST, SECOND]) {
    await createOpeningDay(manager, { date, events: [{ name: "E2E Klubaften", type: "club_night" }] });
    await deleteExpensesOn(manager, date);
  }
  await ensureDj(manager, DJ_NAME, "local");
  const staffCategory = await expenseCategoryId(manager, "Personale");
  const password = await createReadyUser(manager, BOOKER);
  await manager.dispose();

  // Step 1 – booker: DJ fee 8.000,00 on the second evening for the DJ.
  await logIn(page, BOOKER.username, password);
  await page.goto(`/aftener/${SECOND}/udgifter`);
  await expect(page.getByRole("heading", { name: /Udgifter/ })).toBeVisible();

  const form = expenseForm(page);
  await form.getByLabel("Kategori", { exact: true }).selectOption({ label: "DJ-honorar" });
  await form.getByLabel("Beløb", { exact: true }).fill("8.000,00");
  await form.getByLabel("DJ", { exact: true }).selectOption({ label: DJ_NAME });
  await form.getByRole("button", { name: "Gem udgift" }).click();
  await expect(page.getByTestId("expenses-total")).toContainText("8.000,00 kr.");
  await expect(page.getByTestId("expense-list").getByText(DJ_NAME)).toBeVisible();

  // Step 3 – booker: Personale is not offered (only artist categories).
  await expect(
    form.getByLabel("Kategori", { exact: true }).locator("option", { hasText: "Personale" }),
  ).toHaveCount(0);

  // Step 2 – booker: hotel 1.500,00 split on both evenings = 750,00 on each.
  await form.getByLabel("Kategori", { exact: true }).selectOption({ label: "Hotel" });
  await form.getByLabel("Beløb", { exact: true }).fill("1.500,00");
  await form.getByLabel("Fordel på flere aftener").check();
  await form.getByRole("checkbox", { name: new RegExp(shown(FIRST).replace(/\./g, "\\.")) }).check();
  await form.getByRole("button", { name: "Gem udgift" }).click();
  await expect(page.getByTestId("expenses-total")).toContainText("8.750,00 kr.");
  await expect(page.getByTestId("expense-list").getByText("Fordelt på flere aftener")).toBeVisible();

  await page.goto(`/aftener/${FIRST}/udgifter`);
  await expect(page.getByTestId("expenses-total")).toContainText("750,00 kr.");

  // Step 3 – the API answers 403 if the booker tries Personale anyway.
  const bookerApi = await loginAs(BOOKER.username, password);
  const forbidden = await bookerApi.post("/api/v1/expenses", {
    data: { categoryId: staffCategory, amountOre: 1200000, dates: [SECOND] },
  });
  expect(forbidden.status()).toBe(403);
  await bookerApi.dispose();

  // Step 4 – manager: Personale 12.000,00 on the second evening.
  const managerPage = await browser.newPage();
  const { username, password: managerPassword } = managerCredentials();
  await logIn(managerPage, username, managerPassword);
  await managerPage.goto(`/aftener/${SECOND}/udgifter`);
  const managerForm = expenseForm(managerPage);
  await managerForm.getByLabel("Kategori", { exact: true }).selectOption({ label: "Personale" });
  await managerForm.getByLabel("Beløb", { exact: true }).fill("12.000,00");
  await managerForm.getByRole("button", { name: "Gem udgift" }).click();
  await expect(managerPage.getByTestId("expenses-total")).toContainText("20.750,00 kr.");
  await managerPage.close();
});
