// US5 (T108): quickstart V7 in the browser, as the booker. A search on an organizer gives all
// its evenings in one search, newest first (SC-011); a new organizer has none; an evening shows
// its figures and night report in one place, or says plainly that the night report is missing;
// key figures for a DJ (on one evening) and an organizer; Saturdays side by side, with and
// without special conditions. The evenings are put in through the API in this spec's own past
// month, with the figures of the January 2026 evenings in quickstart.md (section 5).
import { expect, test, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import {
  createOpeningDay,
  createReadyUser,
  ensureDj,
  ensureOrganizer,
  loginAsManager,
  openingDate,
  specMonth,
} from "./support/api";

// This spec owns its own past month (index 4 = May 2020, where the 1st is a Friday); other
// specs use other indexes.
const MONTH = specMonth(4);
const MONTH_END = `${MONTH.slice(0, 7)}-31`;
const PLANNED_FRIDAY = openingDate(MONTH, 1); // as 2026-01-02: Crew A, no figures
const SATURDAY = openingDate(MONTH, 2); // as 2026-01-03: Crew A · DJ Alfa, the outdoor bar closed
const CONCERT_SATURDAY = openingDate(MONTH, 16); // as 2026-01-17: two events, Crew B · DJ Beta
const FRIDAY = openingDate(MONTH, 22); // as 2026-01-30: Crew A · DJ Alfa, guest counts, night report
const HOLIDAY_SATURDAY = openingDate(MONTH, 23); // as 2026-01-24: Crew B, marked "Skoleferie"

const CREW_A = "V7 Crew A";
const CREW_B = "V7 Crew B";
const DJ_ALFA = "V7 DJ Alfa";
const DJ_BETA = "V7 DJ Beta";
const NARRATIVE = "Fuldt hus fra midnat og god stemning på dansegulvet.";
const PROBLEMS = "Lang kø ved garderoben omkring kl. 1.";
const BOOKER = { username: "e2e-us5-booker", password: "e2e-us5-password-1", role: "booker" } as const;

let bookerPassword = "";

/** 2020-05-22 → 22.05.2020 (as the pages show dates) */
const shown = (iso: string) => iso.split("-").reverse().join(".");

/** The date as shown, optionally after the weekday, e.g. /Fredag 22\.05\.2020/ */
const shownPattern = (iso: string, weekday?: string) =>
  new RegExp(`${weekday ? `${weekday} ` : ""}${shown(iso).replace(/\./g, "\\.")}`);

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

async function putGuestCounts(
  api: APIRequestContext,
  date: string,
  data: { paying: number; guestList: number; regularPlusOne: number; companions: number },
) {
  await ok(await api.put(`/api/v1/opening-days/${date}/guest-counts`, { data }), `Guest counts ${date}`);
}

async function seed() {
  const api = await loginAsManager();
  const crewA = await ensureOrganizer(api, CREW_A);
  const crewB = await ensureOrganizer(api, CREW_B);
  const alfa = await ensureDj(api, DJ_ALFA, "local");
  const beta = await ensureDj(api, DJ_BETA, "international");

  await createOpeningDay(api, {
    date: PLANNED_FRIDAY,
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewA }],
  });
  await createOpeningDay(api, {
    date: SATURDAY,
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewA, djIds: [alfa] }],
  });
  // DJ Beta plays at both events; the evening still counts once in the key figures.
  await createOpeningDay(api, {
    date: CONCERT_SATURDAY,
    events: [
      { name: "Metalkoncert", type: "early_event", organizerId: crewB, djIds: [beta] },
      { name: "Klubaften", type: "club_night", organizerId: crewB, djIds: [beta] },
    ],
  });
  await createOpeningDay(api, {
    date: FRIDAY,
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewA, djIds: [alfa] }],
  });
  await createOpeningDay(api, {
    date: HOLIDAY_SATURDAY,
    specialCondition: "school_holiday",
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewB }],
  });

  // As night report 2, with the guest counts it gets later (quickstart V8).
  await putRevenues(api, SATURDAY, {
    entrance: registered(2242000),
    main_bar: registered(4469000),
    backyard: closed,
    wardrobe: registered(594000),
  });
  await putGuestCounts(api, SATURDAY, { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 });
  // As night report 3: no guest counts and no night report.
  await putRevenues(api, CONCERT_SATURDAY, {
    entrance: registered(2452000),
    main_bar: registered(5142525),
    backyard: registered(1148500),
    wardrobe: registered(582000),
  });
  await putRevenues(api, HOLIDAY_SATURDAY, {
    entrance: registered(400000),
    main_bar: registered(650000),
    backyard: closed,
    wardrobe: registered(70000),
  });
  // As night report 1.
  await putRevenues(api, FRIDAY, {
    entrance: registered(2605000),
    main_bar: registered(4450700),
    backyard: registered(722500),
    wardrobe: { status: "missing", missingReason: "Kassen kunne ikke printe" },
  });
  await putGuestCounts(api, FRIDAY, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 });
  await ok(
    await api.put(`/api/v1/opening-days/${FRIDAY}/night-report`, {
      data: { moodScore: 4, narrative: NARRATIVE, problems: PROBLEMS, followUpNotes: "Ekstra mand i garderoben." },
    }),
    "Night report",
  );

  bookerPassword = await createReadyUser(api, BOOKER);
  await api.dispose();
}

async function logInAsBooker(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Brugernavn").fill(BOOKER.username);
  await page.getByLabel("Adgangskode").fill(bookerPassword);
  await page.getByRole("button", { name: "Log ind" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test.beforeAll(async () => {
  await seed();
});

test("a search on an organizer shows all its evenings, newest first (V7, SC-011)", async ({ page }) => {
  await logInAsBooker(page);
  await page.goto("/aftener");
  await page.getByLabel("Arrangør", { exact: true }).selectOption({ label: CREW_A });
  await expect(page).toHaveURL(/organizerId=\d+/);

  // One link per evening, with the date, the events and the guest counts.
  const evenings = page.getByRole("region", { name: "Søgeresultat" }).getByRole("link");
  await expect(evenings).toHaveText([
    shownPattern(FRIDAY, "Fredag"),
    shownPattern(SATURDAY, "Lørdag"),
    shownPattern(PLANNED_FRIDAY, "Fredag"),
  ]);
  await expect(evenings.nth(0)).toContainText(`Lineup: ${DJ_ALFA}`);
  await expect(evenings.nth(0)).toContainText("Betalende gæster: 600 · Gæster i alt: 675");
  await expect(evenings.nth(0)).not.toContainText("Night report mangler");
  await expect(evenings.nth(2)).toContainText("Night report mangler");

  // Each evening opens with its figures and night report.
  await evenings.nth(0).click();
  await expect(page).toHaveURL(new RegExp(`/aftener/${FRIDAY}$`));
  await expect(page.getByRole("region", { name: "Aftenen samlet" })).toContainText("4 af 5");
});

test("a new organizer without evenings: 'Ingen aftener fundet' (V7)", async ({ page }) => {
  // A new name on every run, since names are unique.
  const crewC = `V7 Crew C ${Date.now().toString(36)}`;
  await logInAsBooker(page);
  await page.goto("/arrangorer");
  const form = page.getByRole("form", { name: "Opret arrangør" });
  await form.getByLabel("Navn").fill(crewC);
  await form.getByRole("button", { name: "Opret" }).click();
  await expect(page.getByRole("list", { name: "Arrangører" }).getByRole("link", { name: crewC })).toBeVisible();

  await page.goto("/aftener");
  await page.getByLabel("Arrangør", { exact: true }).selectOption({ label: crewC });
  await expect(page.getByText("Ingen aftener fundet.")).toBeVisible();
});

test("an evening shows lineup, organizer, night report, guests and revenue in one place (V7)", async ({
  page,
}) => {
  await logInAsBooker(page);
  await page.goto(`/aftener/${FRIDAY}`);
  const overview = page.getByRole("region", { name: "Aftenen samlet" });
  await expect(overview).toContainText(`Arrangør: ${CREW_A}`);
  await expect(overview).toContainText(`Lineup: ${DJ_ALFA}`);
  await expect(overview).toContainText("4 af 5");
  await expect(overview).toContainText(NARRATIVE);
  await expect(overview).toContainText(PROBLEMS);
  await expect(overview.getByTestId("overview-paying-guests")).toHaveText("600");
  await expect(overview.getByTestId("overview-total-guests")).toHaveText("675");
  await expect(overview.getByTestId("overview-entrance")).toHaveText("26.050,00 kr.");
  await expect(overview.getByTestId("overview-bar")).toHaveText("51.732,00 kr.");

  // The booker sees neither the result nor the cash count (contracts/README.md).
  await expect(page.getByRole("region", { name: "Resultat" })).toHaveCount(0);
  await expect(page.getByText("Kasseopgørelse")).toHaveCount(0);

  // Without a night report, the evening says so plainly.
  await page.goto(`/aftener/${CONCERT_SATURDAY}`);
  const concert = page.getByRole("region", { name: "Aftenen samlet" });
  await expect(concert).toContainText("Metalkoncert");
  await expect(concert.getByText("Night report mangler")).toBeVisible();
  await expect(concert.getByTestId("overview-paying-guests")).toHaveText("mangler");
  await expect(concert.getByTestId("overview-bar")).toHaveText("62.910,25 kr.");

  // No dashboard and no fixed costs for the booker.
  const menu = page.getByRole("navigation", { name: "Hovedmenu" });
  await expect(menu.getByRole("link", { name: "Sammenlign" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Faste udgifter" })).toHaveCount(0);
  await page.goto("/faste-udgifter");
  await expect(page.getByText("Ingen adgang")).toBeVisible();
});

test("key figures for a DJ on one evening and for an organizer, with the night reports (V7)", async ({
  page,
}) => {
  await logInAsBooker(page);
  await page.goto("/djs");
  await page.getByRole("link", { name: DJ_BETA }).click();
  await expect(page.getByRole("heading", { level: 1, name: DJ_BETA })).toBeVisible();
  await expect(page.getByText("Nøgletallene bygger på én aften.")).toBeVisible();
  await expect(page.getByTestId("stats-night-count")).toHaveText("1");
  await expect(page.getByTestId("stats-avg-paying")).toHaveText("mangler");
  await expect(page.getByTestId("stats-avg-revenue")).toHaveText("87.430,25 kr.");

  await page.goto("/arrangorer");
  await page.getByRole("link", { name: CREW_A, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: CREW_A })).toBeVisible();
  // Three evenings; the averages use the two with figures: (520 + 600) / 2 and
  // (67.110,00 + 77.782,00) / 2.
  await expect(page.getByTestId("stats-night-count")).toHaveText("3");
  await expect(page.getByTestId("stats-avg-paying")).toHaveText("560,0");
  await expect(page.getByTestId("stats-avg-revenue")).toHaveText("72.446,00 kr.");
  await expect(page.getByText("Nøgletallene bygger på én aften.")).toHaveCount(0);

  const nights = page.getByRole("table", { name: "Aftener med nøgletal" });
  await expect(nights.locator("tbody").getByRole("row")).toHaveText([
    shownPattern(FRIDAY),
    shownPattern(SATURDAY),
    shownPattern(PLANNED_FRIDAY),
  ]);
  await nights.getByRole("link", { name: `Åbn night report for ${shown(FRIDAY)}` }).click();
  await expect(page.getByRole("region", { name: "Aftenen samlet" })).toContainText(PROBLEMS);
});

test("Saturdays side by side with bar sales per guest, and without special conditions (V7)", async ({
  page,
}) => {
  await logInAsBooker(page);
  await page.goto(`/sammenlign?from=${MONTH}&to=${MONTH_END}`);
  await expect(page.getByText("Vælg en ugedag eller en arrangør for at sammenligne.")).toBeVisible();

  await page.getByLabel("Ugedag", { exact: true }).selectOption({ label: "Lørdag" });
  await expect(page).toHaveURL(/weekday=6/);
  const rows = page.getByRole("table", { name: "Aftener side om side" }).locator("tbody").getByRole("row");
  await expect(rows).toHaveText([shownPattern(SATURDAY), shownPattern(CONCERT_SATURDAY), shownPattern(HOLIDAY_SATURDAY)]);

  const row = (iso: string) => rows.filter({ hasText: shown(iso) });
  // 44.690,00 kr. bar sales (the outdoor bar was closed) on 520 paying of 583 guests.
  await expect(row(SATURDAY)).toContainText("22.420,00 kr.");
  await expect(row(SATURDAY)).toContainText("44.690,00 kr.");
  await expect(row(SATURDAY).getByTestId("compare-bar-per-paying-guest")).toHaveText("85,94 kr.");
  await expect(row(SATURDAY).getByTestId("compare-bar-per-guest")).toHaveText("76,66 kr.");
  // Without guest counts, bar sales per guest are missing.
  await expect(row(CONCERT_SATURDAY)).toContainText("62.910,25 kr.");
  await expect(row(CONCERT_SATURDAY).getByTestId("compare-bar-per-paying-guest")).toHaveText("mangler");
  await expect(row(CONCERT_SATURDAY).getByTestId("compare-bar-per-guest")).toHaveText("mangler");
  await expect(row(HOLIDAY_SATURDAY)).toContainText("Skoleferie");

  await page.getByLabel("Udelad særlige forhold").check();
  await expect(page).toHaveURL(/excludeSpecial=true/);
  await expect(rows).toHaveText([shownPattern(SATURDAY), shownPattern(CONCERT_SATURDAY)]);
});
