// US6 (T119): quickstart V8 (closing, corrections and history) and "Afslut aften" from V2 in
// the browser. Closing cannot be undone, so every run – and each of the two projects – takes
// dates that have no opening day yet in this spec's months.
import { expect, test, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import {
  createOpeningDay,
  createReadyUser,
  freeOpeningDates,
  getOpeningDay,
  loginAs,
  loginAsManager,
  managerCredentials,
  specMonth,
} from "./support/api";

// This spec owns the June months 2020–2025 (indexes 5, 17, …, 65); other specs use other indexes.
const MONTHS = [5, 17, 29, 41, 53, 65].map(specMonth);
const SHIFT_MANAGER = { username: "e2e-us6-shift", password: "e2e-us6-password-1", role: "shift_manager" } as const;
const CLUB_NIGHT = { name: "E2E Klubaften", type: "club_night" } as const;

const CLOSED = "Aftenen er afsluttet. Kun en manager kan ændre den.";
const INCOMPLETE = "Aftenen kan ikke afsluttes, før det manglende er udfyldt.";
const BLOCKING = "Skal udfyldes, før aftenen kan afsluttes";
const NOT_BLOCKING = "Mangler, men forhindrer ikke afslutning";
const AFFECTS_MONTH = "Påvirker månedens andel af faste udgifter";

/** 2020-06-03 → 03.06.2020 (as the pages show dates) */
const shown = (iso: string) => iso.split("-").reverse().join(".");

type RevenueInput =
  | { status: "registered"; amountOre: number }
  | { status: "closed" }
  | { status: "missing"; missingReason: string };

async function ok(response: APIResponse, what: string): Promise<void> {
  if (!response.ok()) throw new Error(`${what} failed: ${response.status()} ${await response.text()}`);
}

async function put(api: APIRequestContext, path: string, data: object, what: string): Promise<void> {
  await ok(await api.put(`/api/v1/opening-days/${path}`, { data }), what);
}

async function putRevenues(api: APIRequestContext, date: string, revenues: Record<string, RevenueInput>) {
  for (const [source, data] of Object.entries(revenues)) {
    await put(api, `${date}/revenues/${source}`, data, `Revenue ${source} ${date}`);
  }
}

/** The spec's shift manager: logged in through the API, and the password for the browser. */
async function shiftManager(manager: APIRequestContext) {
  const password = await createReadyUser(manager, SHIFT_MANAGER);
  return { password, api: await loginAs(SHIFT_MANAGER.username, password) };
}

/** The name the pages show for the logged-in user: the display name, or else the username. */
async function shownName(api: APIRequestContext): Promise<string> {
  const response = await api.get("/api/v1/auth/me");
  await ok(response, "Reading the current user");
  const me = (await response.json()) as { username: string; displayName: string | null };
  return me.displayName ?? me.username;
}

async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Brugernavn").fill(username);
  await page.getByLabel("Adgangskode").fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("V8: the shift manager closes a complete evening, and the manager corrects it and reads the history", async ({
  page,
}) => {
  const manager = await loginAsManager();
  const shift = await shiftManager(manager);
  const [date, otherDate] = await freeOpeningDates(manager, MONTHS, 2);
  await createOpeningDay(manager, { date, ageLimit: 18, entrancePriceOre: 6000, events: [CLUB_NIGHT] });

  // The revenues and the cash count are registered (quickstart V3); guests and night report are not.
  await putRevenues(shift.api, date, {
    entrance: { status: "registered", amountOre: 2242000 },
    main_bar: { status: "registered", amountOre: 4469000 },
    backyard: { status: "closed" },
    wardrobe: { status: "registered", amountOre: 594000 },
  });
  await put(shift.api, `${date}/cash-count`, { differenceOre: -7000, floatStartOre: 69000, cashTotalOre: 167000 }, "Cash count");
  // One more evening in the same month changes the month's share of the fixed costs (V5, step 6).
  await createOpeningDay(shift.api, { date: otherDate, events: [CLUB_NIGHT] });

  // Step 1: the evening cannot be closed yet, and the screen says what is missing.
  await logIn(page, SHIFT_MANAGER.username, shift.password);
  await page.goto(`/aftener/${date}/registrering`);
  const panel = page.getByRole("region", { name: "Hvad mangler" });
  await expect(panel.getByRole("list", { name: BLOCKING }).getByRole("listitem")).toHaveText([
    "Gæstetal: ikke registreret",
    "Night report: ikke udfyldt",
  ]);
  await panel.getByRole("button", { name: "Afslut aften" }).click();
  await expect(panel.getByRole("alert")).toContainText(INCOMPLETE);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const refused = await shift.api.post(`/api/v1/opening-days/${date}/close`);
  expect(refused.status()).toBe(409);
  const problem = (await refused.json()) as { title: string; missing: { code: string }[] };
  expect(problem.title).toBe(INCOMPLETE);
  expect(problem.missing.map((m) => m.code)).toEqual(["guest_counts_incomplete", "night_report_incomplete"]);

  // Step 2: guests, the night report and the corrected entrance (22.420,00 → 22.520,00).
  await page.getByLabel("Betalende gæster", { exact: true }).fill("520");
  await page.getByLabel("Gæsteliste", { exact: true }).fill("35");
  await page.getByLabel("Bakkemønt", { exact: true }).fill("20");
  await page.getByLabel("Ledsagere", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Gem gæstetal" }).click();
  await expect(page.getByTestId("guests-total")).toHaveText("583");

  await page.getByRole("link", { name: "Åbn night report" }).click();
  await page.getByRole("radiogroup", { name: "Stemning" }).getByRole("radio", { name: "4" }).click();
  await page.getByLabel("Aftenens forløb").fill("Fuldt hus fra midnat.");
  await page.getByRole("button", { name: "Gem night report" }).click();
  await expect(page.getByText("Night report gemt.")).toBeVisible();
  await page.getByRole("link", { name: "Tilbage til registrering" }).click();

  await page.getByLabel("Entré, beløb").fill("22.520,00");
  await page.getByRole("button", { name: "Gem indtægter" }).click();
  await expect(page.getByTestId("revenue-total")).toContainText("73.150,00 kr.");
  await expect(panel.getByRole("list", { name: BLOCKING })).toHaveCount(0);
  await expect(panel).toContainText("Alt er registreret.");

  // The manager sees the corrected revenue at once. (The result stays provisional: the evening
  // has no staff expense yet, and that does not stop the closing.)
  const result = await manager.get(`/api/v1/opening-days/${date}/result`);
  await ok(result, "Reading the result");
  expect(await result.json()).toMatchObject({ status: "planned", revenueTotalOre: 7315000 });

  // Step 3: "Afslut aften" asks for confirmation and then closes the evening.
  await panel.getByRole("button", { name: "Afslut aften" }).click();
  const dialog = page.getByRole("dialog", { name: "Afslut aftenen?" });
  await expect(dialog).toContainText("kun en manager");
  await dialog.getByRole("button", { name: "Afslut aften" }).click();
  await expect(dialog).toHaveCount(0);

  const closedNotice = page.getByRole("region", { name: "Aftenen er afsluttet" });
  await expect(closedNotice).toContainText(`Afsluttet af ${SHIFT_MANAGER.username}`);
  await expect(closedNotice).toContainText("Kun en manager kan rette tallene nu.");
  await expect(page.getByRole("button", { name: "Gem indtægter" })).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  expect(await getOpeningDay(manager, date)).toMatchObject({
    status: "closed",
    closedBy: { username: SHIFT_MANAGER.username },
  });

  // Step 4: only a manager may change a closed evening (Å-04).
  const blocked = await shift.api.put(`/api/v1/opening-days/${date}/revenues/main_bar`, {
    data: { status: "registered", amountOre: 4500000 },
  });
  expect(blocked.status()).toBe(403);
  expect(((await blocked.json()) as { title: string }).title).toBe(CLOSED);
  await page.reload();
  await expect(page.getByText(CLOSED)).toBeVisible();

  // Step 5: the manager corrects the wardrobe (5.940,00 → 6.000,00) on the closed evening.
  await page.context().clearCookies();
  const managerLogin = managerCredentials();
  await logIn(page, managerLogin.username, managerLogin.password);
  await page.goto(`/aftener/${date}/registrering`);
  await expect(page.getByRole("region", { name: "Aftenen er afsluttet" })).toContainText(
    `Afsluttet af ${SHIFT_MANAGER.username}`,
  );
  await page.getByLabel("Garderobe, beløb").fill("6.000,00");
  await page.getByRole("button", { name: "Gem indtægter" }).click();
  await expect(page.getByTestId("revenue-total")).toContainText("73.210,00 kr.");

  // Step 6: the history shows who registered and corrected what, newest first.
  const managerName = await shownName(manager);
  await page.getByRole("link", { name: "Se historik" }).click();
  await expect(page.getByRole("heading", { name: `Historik ${shown(date)}` })).toBeVisible();
  const entries = page.getByRole("list", { name: "Historik" }).getByRole("listitem");

  const wardrobe = entries.filter({ hasText: "Garderobe · Beløb" });
  await expect(entries.first()).toContainText("Garderobe · Beløb");
  await expect(wardrobe).toContainText(managerName);
  await expect(wardrobe).toContainText("Rettet");
  await expect(wardrobe).toContainText("5.940,00 kr.");
  await expect(wardrobe).toContainText("6.000,00 kr.");
  await expect(wardrobe.getByText(AFFECTS_MONTH)).toHaveCount(0);

  const entrance = entries.filter({ hasText: "Entré · Beløb" });
  await expect(entrance).toContainText(SHIFT_MANAGER.username);
  await expect(entrance).toContainText("22.420,00 kr.");
  await expect(entrance).toContainText("22.520,00 kr.");

  const closing = entries.filter({ hasText: `Åbningsdag ${shown(date)} · Status` });
  await expect(closing).toContainText(SHIFT_MANAGER.username);
  await expect(closing).toContainText("Planlagt");
  await expect(closing).toContainText("Afsluttet");

  const otherDay = entries.filter({ hasText: `Åbningsdag ${shown(otherDate)}` });
  await expect(otherDay).toContainText("Oprettet");
  await expect(otherDay).toContainText(SHIFT_MANAGER.username);
  await expect(otherDay).toContainText(AFFECTS_MONTH);

  await shift.api.dispose();
  await manager.dispose();
});

test("V2: an evening with a missing wardrobe and a reason can be closed", async ({ page }) => {
  const manager = await loginAsManager();
  const shift = await shiftManager(manager);
  const [date] = await freeOpeningDates(manager, MONTHS, 1);
  await createOpeningDay(manager, { date, entrancePriceOre: 6000, events: [CLUB_NIGHT] });

  await putRevenues(shift.api, date, {
    entrance: { status: "registered", amountOre: 2605000 },
    main_bar: { status: "registered", amountOre: 4450700 },
    backyard: { status: "registered", amountOre: 722500 },
    wardrobe: { status: "missing", missingReason: "Kassen kunne ikke printe" },
  });
  await put(shift.api, `${date}/guest-counts`, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 }, "Guests");
  await put(shift.api, `${date}/cash-count`, { differenceOre: 16500, floatStartOre: 58000, cashTotalOre: 80000 }, "Cash count");
  await put(
    shift.api,
    `${date}/night-report`,
    {
      moodScore: 4,
      narrative: "Rolig start, fyldt dansegulv efter midnat.",
      followUpNotes: "Skift pære i garderoben.",
    },
    "Night report",
  );

  await logIn(page, SHIFT_MANAGER.username, shift.password);
  await page.goto(`/aftener/${date}/registrering`);

  // The missing wardrobe has a reason, so it does not stop the closing.
  const panel = page.getByRole("region", { name: "Hvad mangler" });
  await expect(panel.getByRole("list", { name: NOT_BLOCKING }).getByRole("listitem")).toHaveText([
    "Garderobe: mangler (kassen kunne ikke printe)",
  ]);
  await expect(panel.getByRole("list", { name: BLOCKING })).toHaveCount(0);

  await panel.getByRole("button", { name: "Afslut aften" }).click();
  const dialog = page.getByRole("dialog", { name: "Afslut aftenen?" });
  await expect(dialog).toContainText("Garderobe: mangler (kassen kunne ikke printe)");
  await dialog.getByRole("button", { name: "Afslut aften" }).click();

  await expect(page.getByRole("region", { name: "Aftenen er afsluttet" })).toContainText(
    `Afsluttet af ${SHIFT_MANAGER.username}`,
  );
  expect(await getOpeningDay(manager, date)).toMatchObject({
    status: "closed",
    isProvisional: true,
    revenueTotalOre: 7778200,
    totalGuests: 675,
    closedBy: { username: SHIFT_MANAGER.username },
  });

  await shift.api.dispose();
  await manager.dispose();
});
