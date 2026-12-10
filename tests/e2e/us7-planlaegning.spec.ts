// US7 (T127): quickstart V10 in the browser. The booker plans an upcoming evening with the
// organizer and the DJs chosen from the lists (or created from the same field), the shift manager
// cannot open it before the date, and its event is filled in on the night report when the evening
// comes. The booker marks an evening "Skoleferie" and compares Fridays with and without it; the
// manager compares Saturdays before and after a change and reads the basis for staffing. Last, the
// booker deletes the planned evening again. The evenings are put in through the API in this spec's
// own past month, with the figures of the January 2026 evenings in quickstart.md (V10).
import { expect, test, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import {
  createOpeningDay,
  createReadyUser,
  deleteExpensesOn,
  ensureDj,
  ensureOrganizer,
  expenseCategoryId,
  loginAsManager,
  managerCredentials,
  openingDate,
  specMonth,
} from "./support/api";

// This spec owns its own past month (index 6 = July 2020, where the 1st is a Wednesday); other
// specs use other indexes.
const MONTH = specMonth(6);
const MONTH_END = `${MONTH.slice(0, 7)}-31`;
const HOLIDAY_FRIDAY = openingDate(MONTH, 3); // as 2026-01-02: Crew A, no figures, marked in step 4
const SATURDAY = openingDate(MONTH, 4); // as 2026-01-03: Crew A · DJ Alfa, entrance price 60,00 kr.
const CONCERT_SATURDAY = openingDate(MONTH, 18); // as 2026-01-17: two events, no guest counts
const FRIDAY = openingDate(MONTH, 24); // as 2026-01-30: Crew A · DJ Alfa, the wardrobe missing
const STAFF_SATURDAY = openingDate(MONTH, 25); // as 2026-01-24: Crew B, staff expense 9.000,00 kr.
// The change came between the 10th and the 11th (quickstart V10, step 6).
const BEFORE = { from: MONTH, to: openingDate(MONTH, 10) };
const AFTER = { from: openingDate(MONTH, 11), to: MONTH_END };

const CREW_A = "V10 Crew A";
const CREW_B = "V10 Crew B";
const DJ_ALFA = "V10 DJ Alfa";
const DJ_BETA = "V10 DJ Beta";
const BOOKER = { username: "e2e-us7-booker", password: "e2e-us7-password-1", role: "booker" } as const;
const SHIFT_MANAGER = { username: "e2e-us7-shift", password: "e2e-us7-password-1", role: "shift_manager" } as const;
const OUTSIDE_SCOPE = "Aftenen ligger uden for det, din rolle har adgang til.";

let bookerPassword = "";
let shiftPassword = "";

/** 2020-07-24 → 24.07.2020 (as the pages show dates) */
const shown = (iso: string) => iso.split("-").reverse().join(".");

/** The date as shown, e.g. /24\.07\.2020/ */
const shownPattern = (iso: string) => new RegExp(shown(iso).replace(/\./g, "\\."));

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
    date: HOLIDAY_FRIDAY,
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewA }],
  });
  await createOpeningDay(api, {
    date: SATURDAY,
    entrancePriceOre: 6000,
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewA, djIds: [alfa] }],
  });
  await createOpeningDay(api, {
    date: CONCERT_SATURDAY,
    entrancePriceOre: 8000,
    events: [
      { name: "Metalkoncert", type: "early_event", organizerId: crewB, djIds: [beta] },
      { name: "Klubaften", type: "club_night", organizerId: crewB, djIds: [beta] },
    ],
  });
  await createOpeningDay(api, {
    date: FRIDAY,
    entrancePriceOre: 8000,
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewA, djIds: [alfa] }],
  });
  await createOpeningDay(api, {
    date: STAFF_SATURDAY,
    entrancePriceOre: 8000,
    events: [{ name: "Klubaften", type: "club_night", organizerId: crewB }],
  });
  // A rerun starts without the marking the booker sets in step 4.
  await ok(
    await api.patch(`/api/v1/opening-days/${HOLIDAY_FRIDAY}`, {
      data: { specialCondition: null, specialConditionNote: null },
    }),
    "Clearing the marking",
  );

  await putRevenues(api, SATURDAY, {
    entrance: registered(2252000),
    main_bar: registered(4469000),
    backyard: closed,
    wardrobe: registered(600000),
  });
  await putGuestCounts(api, SATURDAY, { paying: 520, guestList: 35, regularPlusOne: 20, companions: 8 });
  await putRevenues(api, CONCERT_SATURDAY, {
    entrance: registered(2452000),
    main_bar: registered(5142525),
    backyard: registered(1148500),
    wardrobe: registered(582000),
  });
  await putRevenues(api, STAFF_SATURDAY, {
    entrance: registered(400000),
    main_bar: registered(650000),
    backyard: closed,
    wardrobe: registered(70000),
  });
  await putRevenues(api, FRIDAY, {
    entrance: registered(2605000),
    main_bar: registered(4450700),
    backyard: registered(722500),
    wardrobe: { status: "missing", missingReason: "Kassen kunne ikke printe" },
  });
  await putGuestCounts(api, FRIDAY, { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 });

  // The staff expense of 9.000,00 kr. (a rerun starts from scratch).
  await deleteExpensesOn(api, STAFF_SATURDAY);
  await ok(
    await api.post("/api/v1/expenses", {
      data: { categoryId: await expenseCategoryId(api, "Personale"), amountOre: 900000, dates: [STAFF_SATURDAY] },
    }),
    "Staff expense",
  );

  bookerPassword = await createReadyUser(api, BOOKER);
  shiftPassword = await createReadyUser(api, SHIFT_MANAGER);
  await api.dispose();
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/**
 * The first Friday at least four weeks ahead without an opening day. Each run deletes the evening
 * it plans, but a run that failed half way leaves it, so the next run takes another Friday.
 */
async function freeUpcomingFriday(api: APIRequestContext): Promise<string> {
  const first = new Date();
  first.setUTCDate(first.getUTCDate() + 28);
  while (first.getUTCDay() !== 5) first.setUTCDate(first.getUTCDate() + 1);
  const fridays = Array.from({ length: 20 }, (_, i) => {
    const date = new Date(first);
    date.setUTCDate(first.getUTCDate() + 7 * i);
    return isoDay(date);
  });

  const response = await api.get("/api/v1/opening-days", {
    params: { from: fridays[0], to: fridays[fridays.length - 1], limit: 200 },
  });
  await ok(response, "Listing the upcoming evenings");
  const taken = new Set(((await response.json()) as { items: { date: string }[] }).items.map((d) => d.date));
  const free = fridays.find((date) => !taken.has(date));
  if (!free) throw new Error("No free Friday in the next 20 weeks");
  return free;
}

async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Brugernavn").fill(username);
  await page.getByLabel("Adgangskode").fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function logInAsManager(page: Page) {
  const { username, password } = managerCredentials();
  await logIn(page, username, password);
}

test.beforeAll(async () => {
  await seed();
});

test("V10 steps 1–2: the booker plans an upcoming evening from the lists, the shift manager cannot open it, and the booker deletes it again", async ({
  page,
}) => {
  const manager = await loginAsManager();
  const upcoming = await freeUpcomingFriday(manager);
  // A new name on every run, since names are unique.
  const newDj = `V10 DJ Gamma ${Date.now().toString(36)}`;

  await logIn(page, BOOKER.username, bookerPassword);
  await page.goto("/aftener/ny");
  await page.getByLabel("Dato", { exact: true }).fill(upcoming);
  // A Friday: the age limit is suggested to 21.
  await expect(page.getByLabel("Aldersgrænse (år)")).toHaveValue("21");
  await page.getByLabel("Entrépris").fill("80,00");
  await page.getByRole("button", { name: "Tilføj event" }).click();
  await page.getByLabel("Eventnavn").fill("Klubaften");

  // The organizer is chosen from the list. Typed with other capitals it is still found and not
  // offered as a new one, so the name is spelled the same everywhere (FR-005).
  const organizer = page.getByRole("combobox", { name: "Arrangør", exact: true });
  await organizer.click();
  await page.getByRole("combobox", { name: "Søg arrangør" }).fill(CREW_A.toLowerCase());
  await expect(page.getByRole("option", { name: CREW_A, exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: /^Opret/ })).toHaveCount(0);
  await page.getByRole("option", { name: CREW_A, exact: true }).click();
  await expect(organizer).toHaveText(CREW_A);

  // The lineup: a DJ from the list, and a new one created from the same field.
  const addDj = page.getByRole("button", { name: "Tilføj DJ", exact: true });
  await addDj.click();
  await page.getByRole("combobox", { name: "Søg DJ" }).fill(DJ_ALFA);
  await page.getByRole("option", { name: DJ_ALFA, exact: true }).click();
  await addDj.click();
  await page.getByRole("combobox", { name: "Søg DJ" }).fill(newDj);
  await page.getByRole("option", { name: `Opret «${newDj}»` }).click();
  await expect(page.getByRole("list", { name: "Lineup" }).getByRole("listitem")).toHaveText([DJ_ALFA, newDj]);

  await page.getByRole("button", { name: "Opret aftenen" }).click();
  await expect(page).toHaveURL(new RegExp(`/aftener/${upcoming}$`));
  const overview = page.getByRole("region", { name: "Aftenen samlet" });
  await expect(overview).toContainText(`Arrangør: ${CREW_A}`);
  await expect(overview).toContainText(`Lineup: ${DJ_ALFA}, ${newDj}`);
  const day = await manager.get(`/api/v1/opening-days/${upcoming}`);
  await ok(day, "Reading the planned evening");
  expect(await day.json()).toMatchObject({ ageLimit: 21, entrancePriceOre: 8000, status: "planned" });

  // Step 2: the shift manager can neither see nor register the evening before the date.
  await page.context().clearCookies();
  await logIn(page, SHIFT_MANAGER.username, shiftPassword);
  await page.goto(`/aftener/${upcoming}`);
  await expect(page.getByText("Ingen adgang")).toBeVisible();
  await expect(page.getByText(OUTSIDE_SCOPE)).toBeVisible();
  await page.goto(`/aftener/${upcoming}/registrering`);
  await expect(page.getByText(OUTSIDE_SCOPE)).toBeVisible();

  // An evening with registrations cannot be deleted, and the dialog says why.
  await page.context().clearCookies();
  await logIn(page, BOOKER.username, bookerPassword);
  await page.goto(`/aftener/${SATURDAY}`);
  await page.getByRole("button", { name: "Slet aften" }).click();
  const refusal = page.getByRole("dialog", { name: "Slet aftenen?" });
  await refusal.getByRole("button", { name: "Slet aften" }).click();
  await expect(refusal.getByRole("alert")).toContainText(
    "Aftenen kan ikke slettes, fordi der er registreret indtægter og gæstetal.",
  );
  await refusal.getByRole("button", { name: "Annullér" }).click();
  await expect(refusal).toHaveCount(0);

  // The planned evening is deleted after a confirmation, and the booker is back at the list.
  await page.goto(`/aftener/${upcoming}`);
  await page.getByRole("button", { name: "Slet aften" }).click();
  const confirm = page.getByRole("dialog", { name: "Slet aftenen?" });
  await expect(confirm).toContainText(shown(upcoming));
  await confirm.getByRole("button", { name: "Slet aften" }).click();
  await expect(page).toHaveURL(/\/aftener$/);
  await expect(page.getByText("Aftenen er slettet.")).toBeVisible();
  expect((await manager.get(`/api/v1/opening-days/${upcoming}`)).status()).toBe(404);

  await manager.dispose();
});

test("V10 step 3: when the evening comes, the night report has its event and organizer filled in", async ({
  page,
}) => {
  await logIn(page, SHIFT_MANAGER.username, shiftPassword);
  await page.goto(`/aftener/${STAFF_SATURDAY}/registrering`);
  await page.getByRole("link", { name: "Åbn night report" }).click();
  await expect(page.getByText(`Arrangør: ${CREW_B}`)).toBeVisible();
  await expect(page.getByText("Tilføj et event først")).toHaveCount(0);
});

test("V10 steps 4–5: the booker marks an evening 'Skoleferie', and Fridays are compared with and without it", async ({
  page,
}) => {
  await logIn(page, BOOKER.username, bookerPassword);
  await page.goto(`/aftener/${HOLIDAY_FRIDAY}`);
  const marking = page.getByRole("region", { name: "Særlige forhold" });
  await marking.getByLabel("Markering").selectOption({ label: "Skoleferie" });
  await marking.getByRole("button", { name: "Gem markering" }).click();
  await expect(page.getByText("Markeringen er gemt.")).toBeVisible();
  await expect(page.getByTestId("day-special-condition")).toHaveText("Skoleferie");

  // The marking shows in the search …
  await page.goto(`/aftener?from=${MONTH}&to=${MONTH_END}`);
  const evening = page
    .getByRole("region", { name: "Søgeresultat" })
    .getByRole("link")
    .filter({ hasText: shown(HOLIDAY_FRIDAY) });
  await expect(evening).toContainText("Skoleferie");

  // … and in the comparison, which can leave it out (step 5).
  await page.goto(`/sammenlign?from=${MONTH}&to=${MONTH_END}`);
  await page.getByLabel("Ugedag", { exact: true }).selectOption({ label: "Fredag" });
  const rows = page.getByRole("table", { name: "Aftener side om side" }).locator("tbody").getByRole("row");
  await expect(rows).toHaveText([shownPattern(HOLIDAY_FRIDAY), shownPattern(FRIDAY)]);
  await expect(rows.filter({ hasText: shown(HOLIDAY_FRIDAY) })).toContainText("Skoleferie");
  await page.getByLabel("Udelad særlige forhold").check();
  await expect(rows).toHaveText([shownPattern(FRIDAY)]);

  // The booker compares side by side only (contracts/README.md).
  await expect(page.getByRole("tab", { name: "Før/efter" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Bemanding" })).toHaveCount(0);
});

test("V10 step 6: the manager compares Saturdays before and after a change", async ({ page }) => {
  await logInAsManager(page);
  await page.goto("/sammenlign");
  await page.getByRole("tab", { name: "Før/efter" }).click();
  await page.getByLabel("Ugedag", { exact: true }).selectOption({ label: "Lørdag" });
  await page.getByLabel("Før fra").fill(BEFORE.from);
  await page.getByLabel("Før til").fill(BEFORE.to);
  await page.getByLabel("Efter fra").fill(AFTER.from);
  await page.getByLabel("Efter til").fill(AFTER.to);

  const table = page.getByRole("table", { name: "Før og efter" });
  // Before: one evening; after: two, of which none has guest counts.
  await expect(table.getByTestId("before-night-count")).toHaveText("1");
  await expect(table.getByTestId("after-night-count")).toHaveText("2");
  await expect(table.getByTestId("before-avg-paying")).toHaveText("520,0");
  await expect(table.getByTestId("after-avg-paying")).toHaveText("mangler");
  await expect(table.getByTestId("before-avg-total")).toHaveText("583,0");
  await expect(table.getByTestId("after-avg-total")).toHaveText("mangler");
  // (87.430,25 + 10.500,00) / 2 = 48.965,125 → 48.965,13 kr.
  await expect(table.getByTestId("before-avg-revenue")).toHaveText("67.210,00 kr.");
  await expect(table.getByTestId("after-avg-revenue")).toHaveText("48.965,13 kr.");
  await expect(table.getByTestId("before-prices")).toHaveText("60,00 kr.");
  await expect(table.getByTestId("after-prices")).toHaveText("80,00 kr.");
});

test("V10 step 7: the manager reads the basis for staffing on Saturdays", async ({ page }) => {
  await logInAsManager(page);
  await page.goto(`/sammenlign?from=${MONTH}&to=${MONTH_END}`);
  await page.getByRole("tab", { name: "Bemanding" }).click();
  await page.getByLabel("Ugedag", { exact: true }).selectOption({ label: "Lørdag" });

  const rows = page.getByRole("table", { name: "Aftener med personaleudgift" }).locator("tbody").getByRole("row");
  await expect(rows).toHaveText([shownPattern(SATURDAY), shownPattern(CONCERT_SATURDAY), shownPattern(STAFF_SATURDAY)]);
  // 9.000,00 / 11.200,00 = 80,4 %
  const staffed = rows.filter({ hasText: shown(STAFF_SATURDAY) });
  await expect(staffed.getByTestId("staffing-revenue")).toHaveText("11.200,00 kr.");
  await expect(staffed.getByTestId("staffing-bar")).toHaveText("6.500,00 kr.");
  await expect(staffed.getByTestId("staffing-cost")).toHaveText("9.000,00 kr.");
  await expect(staffed.getByTestId("staffing-share")).toHaveText("80,4 %");
  // An evening without a staff expense says so, so its 0 % is not read as a real figure.
  const unstaffed = rows.filter({ hasText: shown(CONCERT_SATURDAY) });
  await expect(unstaffed.getByTestId("staffing-cost")).toContainText("ingen registreret");
});
