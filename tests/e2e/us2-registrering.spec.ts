// US2 (T077): a shift manager registers quickstart V2 on a phone, sees the provisional
// total, the guest total and "mangler" for the wardrobe, and gets the same registration
// back when the page is opened again. "Afslut aften" belongs to US6 and is not used.
import { expect, test, type Page } from "@playwright/test";
import {
  createOpeningDay,
  createReadyUser,
  loginAsManager,
  openingDate,
  specMonth,
} from "./support/api";

// This spec owns its own past month (index 1); other specs use other indexes.
const SHIFT_MANAGER = { username: "e2e-us2-shift", password: "e2e-us2-password-1", role: "shift_manager" } as const;

async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Brugernavn").fill(username);
  await page.getByLabel("Adgangskode").fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

function revenueRow(page: Page, label: string) {
  return page.getByRole("group", { name: label, exact: true });
}

test("shift manager registers the night and reopens its report", async ({ page }, testInfo) => {
  const date = openingDate(specMonth(1), testInfo.project.name === "desktop" ? 27 : 28);
  const manager = await loginAsManager();
  await createOpeningDay(manager, {
    date,
    entrancePriceOre: 6000,
    events: [{ name: "E2E Klubaften", type: "club_night" }],
  });
  const password = await createReadyUser(manager, SHIFT_MANAGER);
  await manager.dispose();

  await logIn(page, SHIFT_MANAGER.username, password);
  await page.goto(`/aftener/${date}/registrering`);
  await expect(page.getByRole("heading", { name: /Registrering/ })).toBeVisible();

  // Revenues: three registered sources and a missing wardrobe with a reason.
  for (const [label, amount] of [
    ["Entré", "26.050,00"],
    ["Indebar", "44.507,00"],
    ["Udebar", "7.225,00"],
  ] as const) {
    await revenueRow(page, label).getByRole("radio", { name: "Registreret" }).click();
    await page.getByLabel(`${label}, beløb`).fill(amount);
  }
  await revenueRow(page, "Garderobe").getByRole("radio", { name: "Mangler" }).click();
  await page.getByLabel("Garderobe, begrundelse").fill("Kassen kunne ikke printe");
  await page.getByRole("button", { name: "Gem indtægter" }).click();

  await expect(page.getByTestId("revenue-total")).toContainText("77.782,00 kr.");
  await expect(page.getByText("Foreløbig", { exact: true })).toBeVisible();

  // Guests: the definition is shown at each field; the total is 675.
  await expect(page.getByText("Gratis entré med +1 til stamgæster", { exact: false })).toBeVisible();
  await page.getByLabel("Betalende gæster", { exact: true }).fill("600");
  await page.getByLabel("Gæsteliste", { exact: true }).fill("40");
  await page.getByLabel("Bakkemønt", { exact: true }).fill("25");
  await page.getByLabel("Ledsagere", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Gem gæstetal" }).click();
  await expect(page.getByTestId("guests-total")).toHaveText("675");
  await expect(page.getByTestId("guests-paying")).toHaveText("600");

  // Cash count (the difference is allowed to be negative; here it is positive).
  await page.getByLabel("Kassedifference").fill("165,00");
  await page.getByLabel("Byttepenge ved start").fill("580,00");
  await page.getByLabel("Kontant i alt").fill("800,00");
  await page.getByRole("button", { name: "Gem kasseopgørelse" }).click();

  // Night report: the event comes from the opening day.
  await page.getByRole("link", { name: "Åbn night report" }).click();
  await expect(page).toHaveURL(`/aftener/${date}/night-report`);
  const displayedDate = date.split("-").reverse().join(".");
  await expect(page.getByRole("heading", { name: `Night report ${displayedDate}` })).toBeVisible();
  await expect(page.getByText("E2E Klubaften")).toBeVisible();
  await page.getByRole("radiogroup", { name: "Stemning" }).getByRole("radio", { name: "4" }).click();
  await page.getByLabel("Aftenens forløb").fill("Rolig start, fyldt dansegulv efter midnat.");
  await page.getByLabel("Noter til opfølgning").fill("Skift pære i garderoben.");
  await page.getByRole("button", { name: "Gem night report" }).click();
  await expect(page.getByText("Night report gemt.")).toBeVisible();

  // Opening the page again shows the existing registration.
  await page.reload();
  await expect(page.getByLabel("Aftenens forløb")).toHaveValue("Rolig start, fyldt dansegulv efter midnat.");
  await expect(page.getByLabel("Noter til opfølgning")).toHaveValue("Skift pære i garderoben.");
  await expect(
    page.getByRole("radiogroup", { name: "Stemning" }).getByRole("radio", { name: "4" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.getByRole("link", { name: "Tilbage til registrering" }).click();
  await expect(page.getByTestId("revenue-total")).toContainText("77.782,00 kr.");
  await expect(page.getByText("Foreløbig", { exact: true })).toBeVisible();
  await expect(revenueRow(page, "Garderobe").getByRole("radio", { name: "Mangler" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByLabel("Garderobe, begrundelse")).toHaveValue("Kassen kunne ikke printe");
  await expect(page.getByLabel("Entré, beløb")).toHaveValue("26.050,00");
  await expect(page.getByTestId("guests-total")).toHaveText("675");
  await expect(page.getByLabel("Betalende gæster", { exact: true })).toHaveValue("600");
  await expect(page.getByLabel("Kassedifference")).toHaveValue("165,00");
});
