// quickstart V1 in the browser (US-05): login redirect, forced password change, role menus
// and "Ingen adgang" on /dashboard. Test data is created through the REST API.
import { expect, test, type Page } from "@playwright/test";

// The role start pages (/dashboard stub aside) are built in later phases, so open a page
// that exists for every role to see the menu.
async function openShell(page: Page): Promise<void> {
  await page.goto("/skift-adgangskode");
}
import { createReadyUser, createUser, loginAsManager, managerCredentials } from "./support/api";

const suffix = Date.now().toString(36);
const shift = { username: `e2e-shift-${suffix}`, password: "e2e-shift-password-1", role: "shift_manager" as const };
const booker = { username: `e2e-booker-${suffix}`, password: "e2e-booker-password-1", role: "booker" as const };

async function login(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Brugernavn").fill(username);
  await page.getByLabel("Adgangskode").fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
  // Wait until login and the role redirect from "/" are done before navigating on.
  await page.waitForURL((url) => url.pathname !== "/login" && url.pathname !== "/");
}

function menu(page: Page) {
  return page.getByRole("navigation", { name: "Hovedmenu" });
}

test.describe("US1 adgang med roller", () => {
  test("uden login sendes man til /login og ser ingen tal", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel("Brugernavn")).toBeVisible();
  });

  test("første login kræver ny kode, og manageren opretter shift manager og booker", async ({ page }) => {
    // A new user with a start password is forced to choose a new one before anything else.
    const manager = await loginAsManager();
    const forced = { username: `e2e-forced-${suffix}`, password: "e2e-forced-password-1", role: "booker" as const };
    await createUser(manager, forced);

    await login(page, forced.username, forced.password);
    await expect(page).toHaveURL(/\/skift-adgangskode$/);
    // A page that exists in this phase (/aftener and the registration page come later).
    await page.goto("/indstillinger");
    await expect(page).toHaveURL(/\/skift-adgangskode$/);

    await page.getByLabel("Nuværende adgangskode").fill(forced.password);
    await page.getByLabel("Ny adgangskode", { exact: true }).fill("e2e-forced-password-2");
    await page.getByLabel("Gentag ny adgangskode").fill("e2e-forced-password-2");
    await page.getByRole("button", { name: "Skift adgangskode" }).click();
    await expect(page).toHaveURL(/\/aftener$/);

    // The manager creates two users in the browser.
    const creds = managerCredentials();
    await page.context().clearCookies();
    await login(page, creds.username, creds.password);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/indstillinger/brugere");

    for (const user of [shift, booker]) {
      await page.getByLabel("Brugernavn").fill(user.username);
      await page.getByLabel("Visningsnavn").fill(user.username);
      await page.getByLabel("Rolle", { exact: true }).click();
      await page.getByRole("option", { name: user.role === "booker" ? "Booker" : "Shift manager" }).click();
      await page.getByLabel("Startkode").fill(user.password);
      await page.getByRole("button", { name: "Opret bruger" }).click();
      await expect(page.getByText(user.username).first()).toBeVisible();
    }
    await manager.dispose();
  });

  test("hver rolle ser kun sine menupunkter, og /dashboard viser Ingen adgang", async ({ page }) => {
    const manager = await loginAsManager();
    const shiftPassword = await createReadyUser(manager, shift);
    const bookerPassword = await createReadyUser(manager, booker);
    await manager.dispose();

    await login(page, shift.username, shiftPassword);
    await openShell(page);
    await expect(menu(page).getByRole("link", { name: "Registrering" })).toBeVisible();
    await expect(menu(page).getByRole("link", { name: "Aftener" })).toBeVisible();
    await expect(menu(page).getByRole("link", { name: "Dashboard" })).toHaveCount(0);
    await expect(menu(page).getByRole("link", { name: "Indstillinger" })).toHaveCount(0);
    await page.goto("/dashboard");
    await expect(page.getByText("Ingen adgang")).toBeVisible();

    await page.context().clearCookies();
    await login(page, booker.username, bookerPassword);
    await openShell(page);
    await expect(menu(page).getByRole("link", { name: "Arrangører" })).toBeVisible();
    await expect(menu(page).getByRole("link", { name: "DJs" })).toBeVisible();
    await expect(menu(page).getByRole("link", { name: "Registrering" })).toHaveCount(0);
    await expect(menu(page).getByRole("link", { name: "Dashboard" })).toHaveCount(0);
    await page.goto("/dashboard");
    await expect(page.getByText("Ingen adgang")).toBeVisible();
    await page.goto("/indstillinger/brugere");
    await expect(page.getByText("Ingen adgang")).toBeVisible();

    await page.context().clearCookies();
    const creds = managerCredentials();
    await login(page, creds.username, creds.password);
    await openShell(page);
    await expect(menu(page).getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(menu(page).getByRole("link", { name: "Indstillinger" })).toBeVisible();
  });
});
