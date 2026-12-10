// Accessibility (T151, docs/tilgaengelighed.md). axe-core finds no WCAG 2.2 A/AA violations on
// the pages in light and dark mode (the app follows the device's setting), every page has its
// own title and real headings, everything a screen reader reads is Danish, the pages reflow at
// 320 px without cutting text off – also with seven-digit amounts and with the user's own text
// spacing – the focus indicator has 3:1 contrast in both modes, the skip link is the first Tab
// stop, the sticky header never hides the focused element, and the choice buttons on the
// registration page are one radio group that is operated with the arrow keys.
import axe from "axe-core";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { textOutsideBox, focusCoveredByHeader, focusIndicatorContrast } from "./support/a11y";
import {
  createOpeningDay,
  createReadyUser,
  createUser,
  deleteExpensesOn,
  ensureDj,
  ensureOrganizer,
  expenseCategoryId,
  loginAs,
  loginAsManager,
  openingDate,
  specMonth,
} from "./support/api";

// This spec owns its own past month (index 8 = September 2020); other specs use other indexes.
const MONTH = specMonth(8);
const MONTH_END = `${MONTH.slice(0, 8)}30`;
const DATE = openingDate(MONTH, 14);
// An evening with a year's worth of money, so the month's key figures get seven digits.
const BIG_DATE = openingDate(MONTH, 21);
const BIG_MONTH_DASHBOARD = `/dashboard?from=${MONTH}&to=${MONTH_END}`;
// Listed on the users page: one active (with a "Deaktiver" button) and one deactivated.
const ACTIVE_USER = { username: "e2e-a11y-aktiv", password: "e2e-a11y-password-1", role: "booker" } as const;
const INACTIVE_USER = { username: "e2e-a11y-inaktiv", password: "e2e-a11y-password-2", role: "booker" } as const;
// Shown in the header: a display name far wider than a 320 px screen has room for.
const LONG_NAME_USER = {
  username: "e2e-a11y-langt-navn",
  password: "e2e-a11y-password-3",
  role: "booker",
  displayName: "E2E Tilgængelighed med et meget langt visningsnavn",
} as const;

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
// WCAG 1.4.12: the text spacing a user may set with their own style sheet.
const TEXT_SPACING =
  "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }" +
  " p { margin-bottom: 2em !important; }";
// Without transitions a changed style is laid out at once, so the layout is measured as it ends up.
const NO_TRANSITIONS = "*, *::before, *::after { transition: none !important; }";

type Cookies = Awaited<ReturnType<APIRequestContext["storageState"]>>["cookies"];
let managerCookies: Cookies = [];
let longNameCookies: Cookies = [];
const ids = { organizer: 0, dj: 0 };

// axe-core is injected as an inline script; the app's own CSP must not stop the test tool.
test.use({ bypassCSP: true });

test.beforeAll(async () => {
  const manager = await loginAsManager();
  await createOpeningDay(manager, {
    date: DATE,
    entrancePriceOre: 6000,
    events: [{ name: "E2E Tilgængelighed", type: "club_night" }],
  });
  // Seven-digit totals for the month, and an expense that DATE shares with BIG_DATE, so the
  // expenses page shows "Fordelt på flere aftener".
  await createOpeningDay(manager, {
    date: BIG_DATE,
    events: [{ name: "E2E Tilgængelighed store tal", type: "club_night" }],
  });
  for (const date of [DATE, BIG_DATE]) await deleteExpensesOn(manager, date);
  const entrance = await manager.put(`/api/v1/opening-days/${BIG_DATE}/revenues/entrance`, {
    data: { status: "registered", amountOre: 456_789_012 },
  });
  expect(entrance.ok(), await entrance.text()).toBe(true);
  const expense = await manager.post("/api/v1/expenses", {
    data: {
      categoryId: await expenseCategoryId(manager, "Personale"),
      amountOre: 580_246_802,
      dates: [DATE, BIG_DATE],
    },
  });
  expect(expense.ok(), await expense.text()).toBe(true);
  ids.organizer = await ensureOrganizer(manager, "E2E Tilgængelighed Crew");
  ids.dj = await ensureDj(manager, "E2E Tilgængelighed DJ");
  await createUser(manager, ACTIVE_USER);
  await createUser(manager, INACTIVE_USER);
  await deactivate(manager, INACTIVE_USER.username);
  const longNamePassword = await createReadyUser(manager, LONG_NAME_USER);
  managerCookies = (await manager.storageState()).cookies;
  await manager.dispose();

  const longName = await loginAs(LONG_NAME_USER.username, longNamePassword);
  longNameCookies = (await longName.storageState()).cookies;
  await longName.dispose();
});

async function deactivate(manager: APIRequestContext, username: string): Promise<void> {
  const list = await manager.get("/api/v1/users");
  expect(list.ok()).toBe(true);
  const users = (await list.json()) as { id: number; username: string; isActive: boolean }[];
  const user = users.find((u) => u.username === username);
  if (!user) throw new Error(`User ${username} was not created`);
  if (!user.isActive) return;
  const response = await manager.patch(`/api/v1/users/${user.id}`, { data: { isActive: false } });
  expect(response.ok()).toBe(true);
}

/** Waits until the page shows its data: no request in flight and no loading spinner. */
async function settled(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[role='status'] .animate-spin")).toHaveCount(0);
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
}

async function openAsManager(page: Page, path: string): Promise<void> {
  await page.context().addCookies(managerCookies);
  await page.goto(path);
  await settled(page);
}

/** The WCAG 2.2 A/AA violations axe-core finds on the page as it is now, one line each. */
async function axeViolations(page: Page): Promise<string[]> {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async (tags) => {
    const { axe: injected } = window as unknown as { axe: typeof axe };
    const result = await injected.run(document, {
      runOnly: { type: "tag", values: tags },
      resultTypes: ["violations"],
    });
    return result.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => `${node.target.join(" ")}: ${node.failureSummary ?? ""}`),
    }));
  }, WCAG_TAGS);
  return violations.map((v) => `${v.id} – ${v.nodes.join(" | ")}`);
}

function managerPages(): string[] {
  return [
    "/dashboard",
    "/aftener",
    "/aftener/ny",
    `/aftener/${DATE}`,
    `/aftener/${DATE}/registrering`,
    `/aftener/${DATE}/night-report`,
    `/aftener/${DATE}/udgifter`,
    `/aftener/${DATE}/historik`,
    "/arrangorer",
    `/arrangorer/${ids.organizer}`,
    "/djs",
    `/djs/${ids.dj}`,
    "/sammenlign",
    "/faste-udgifter",
    "/indstillinger",
    "/indstillinger/brugere",
    "/indstillinger/kategorier",
    "/indstillinger/maal",
    "/skift-adgangskode",
  ];
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`axe-core i ${colorScheme === "light" ? "lyst" : "mørkt"} tema`, () => {
    test.use({ colorScheme });

    test("login-siden har ingen WCAG-fund", async ({ page }) => {
      await page.goto("/login");
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("managerens sider har ingen WCAG-fund", async ({ page }) => {
      const found: string[] = [];
      for (const path of managerPages()) {
        await openAsManager(page, path);
        found.push(...(await axeViolations(page)).map((violation) => `${path}: ${violation}`));
      }
      expect(found).toEqual([]);
    });

    test("en åben bekræftelsesdialog har ingen WCAG-fund", async ({ page }) => {
      await openAsManager(page, "/indstillinger/brugere");
      // Opening the dialog changes nothing; Escape closes it again.
      await page
        .getByRole("listitem")
        .filter({ hasText: ACTIVE_USER.username })
        .getByRole("button", { name: "Deaktiver" })
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
    });

    test("en feltfejl har ingen WCAG-fund", async ({ page }) => {
      // The field is checked before anything is sent, so nothing is saved.
      await openAsManager(page, `/aftener/${DATE}/registrering`);
      await page.getByLabel("Betalende gæster", { exact: true }).fill("abc");
      await page.getByRole("button", { name: "Gem gæstetal" }).click();
      await expect(page.getByText("Skriv et helt tal på 0 eller derover.")).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fokusmarkering i ${colorScheme === "light" ? "lyst" : "mørkt"} tema`, () => {
    test.use({ colorScheme });

    test("har mindst 3:1 kontrast på knapper, felter, valgknapper og links (WCAG 1.4.11)", async ({ page }) => {
      const weak: string[] = [];
      const measure = async (target: Locator, what: string) => {
        // After a key press, focus() shows the indicator the way keyboard use does.
        await page.keyboard.press("Tab");
        await target.focus();
        expect(await target.evaluate((element) => element.matches(":focus-visible")), what).toBe(true);
        // Measure the indicator as it ends up, not halfway through its transition.
        await target.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
        const { ratio, parts } = await page.evaluate(focusIndicatorContrast);
        if (ratio < 3) weak.push(`${what}: ${parts.join(", ") || "ingen markering"}`);
      };

      await openAsManager(page, `/aftener/${DATE}/registrering`);
      await measure(page.getByRole("button", { name: "Log ud" }), "Log ud (outline-knap i topbjælken)");
      await measure(page.getByRole("link", { name: "Aftener", exact: true }), "menulink");
      await measure(page.getByLabel("Betalende gæster", { exact: true }), "tekstfelt");
      await measure(page.getByRole("button", { name: "Gem gæstetal" }), "knap");
      await page.getByRole("link", { name: "Åbn night report" }).click();
      await measure(page.getByRole("radiogroup", { name: "Stemning" }).getByRole("radio").first(), "valgknap");
      await openAsManager(page, "/indstillinger/brugere");
      await measure(
        page.getByRole("listitem").filter({ hasText: ACTIVE_USER.username }).getByRole("button", { name: "Deaktiver" }),
        "Deaktiver (destruktiv knap)",
      );
      expect(weak).toEqual([]);
    });
  });
}

test.describe("visning på 320 px", () => {
  // 320 CSS pixels is a 1280 px window at 400 % zoom: the content reflows without scrolling
  // sideways (WCAG 1.4.10). Wide tables scroll inside their own box, which is allowed.
  test.use({ viewport: { width: 320, height: 640 } });

  /** What the pages lose at 320 px: sideways scrolling, and text that does not fit its box. */
  async function losses(page: Page, userStyle?: string): Promise<string[]> {
    const lost: string[] = [];
    for (const path of [...managerPages(), BIG_MONTH_DASHBOARD]) {
      await openAsManager(page, path);
      await page.addStyleTag({ content: NO_TRANSITIONS + (userStyle ?? "") });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) lost.push(`${path}: ${overflow} px for bred`);
      lost.push(...(await page.evaluate(textOutsideBox)).map((text) => `${path}: ${text}`));
    }
    return lost;
  }

  test("ingen side ruller vandret eller skærer tekst af", async ({ page }) => {
    expect(await losses(page)).toEqual([]);
  });

  test("brugerens tekstafstand skærer ingen tekst af og giver ingen vandret scroll (WCAG 1.4.12)", async ({ page }) => {
    expect(await losses(page, TEXT_SPACING)).toEqual([]);
  });

  test("store beløb i nøgletallene brydes mellem cifergrupperne i stedet for at blive skåret af", async ({ page }) => {
    await openAsManager(page, BIG_MONTH_DASHBOARD);
    await expect(page.getByTestId("kpi-revenue")).toHaveText(/^\d\.\d{3}\.\d{3},\d{2} kr\.$/);
    await expect(page.getByTestId("kpi-contribution")).toHaveText(/^-\d\.\d{3}\.\d{3},\d{2} kr\.$/);
    expect(await page.evaluate(textOutsideBox)).toEqual([]);
    // The amount may break after each of its two thousands separators, not inside a group of digits.
    await expect(page.getByTestId("kpi-contribution").locator("wbr")).toHaveCount(2);
  });

  test("et langt navn i topbjælken vises helt i stedet for at blive skåret af", async ({ page }) => {
    // Reflow must not lose information: the name wraps onto more lines instead of ending in "…".
    await page.context().addCookies(longNameCookies);
    await page.goto("/skift-adgangskode");
    await settled(page);
    const name = page.locator("header").getByText(LONG_NAME_USER.displayName, { exact: true });
    await expect(name).toBeVisible();
    const cut = await name.evaluate(
      (element) => element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight,
    );
    expect(cut, "navnet er skåret af").toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});

test("hver side har sin egen titel", async ({ page }) => {
  const titles: [string, string][] = [
    ["/dashboard", "Dashboard"],
    ["/aftener", "Aftener"],
    ["/aftener/ny", "Opret aften"],
    [`/aftener/${DATE}`, "Aften"],
    [`/aftener/${DATE}/registrering`, "Registrering"],
    [`/aftener/${DATE}/night-report`, "Night report"],
    [`/aftener/${DATE}/udgifter`, "Udgifter"],
    [`/aftener/${DATE}/historik`, "Historik"],
    ["/arrangorer", "Arrangører"],
    [`/arrangorer/${ids.organizer}`, "Arrangør"],
    ["/djs", "DJs"],
    [`/djs/${ids.dj}`, "DJ"],
    ["/sammenlign", "Sammenlign aftener"],
    ["/faste-udgifter", "Faste udgifter"],
    ["/indstillinger", "Indstillinger"],
    ["/indstillinger/brugere", "Brugere"],
    ["/indstillinger/kategorier", "Udgiftskategorier"],
    ["/indstillinger/maal", "Mål"],
    ["/skift-adgangskode", "Skift adgangskode"],
  ];
  await page.context().addCookies(managerCookies);
  for (const [path, title] of titles) {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} – Natklubben`);
  }
  // Leave the authenticated app before clearing its session to avoid a competing login redirect.
  await page.goto("about:blank");
  await page.context().clearCookies();
  await page.goto("/login");
  await expect(page).toHaveTitle("Log ind – Natklubben");
});

test("sider og afsnit har rigtige overskrifter", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Log ind" })).toBeVisible();

  await openAsManager(page, "/skift-adgangskode");
  await expect(page.getByRole("heading", { level: 1, name: "Skift adgangskode" })).toBeVisible();

  // The registration page: one page heading, and each card's title is a section heading.
  await openAsManager(page, `/aftener/${DATE}/registrering`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  for (const section of ["Indtægter", "Gæster", "Kasseopgørelse (indebar)", "Hvad mangler"]) {
    await expect(page.getByRole("heading", { level: 2, name: section, exact: true })).toBeVisible();
  }
});

test("skærmlæseren læser dansk, også dialogens lukkeknap (WCAG 3.1.1 og 3.1.2)", async ({ page }) => {
  await openAsManager(page, "/indstillinger/brugere");
  await expect(page.locator("html")).toHaveAttribute("lang", "da");

  // Opening the dialog changes nothing; Escape closes it again.
  await page
    .getByRole("listitem")
    .filter({ hasText: ACTIVE_USER.username })
    .getByRole("button", { name: "Deaktiver" })
    .click();
  const dialog = page.getByRole("dialog");
  // The close button shows only an icon; its name is read in Danish like the rest of the page.
  await expect(dialog.getByRole("button", { name: "Luk", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test.describe("tastatur", () => {
  test("springlinket er første tabstop og flytter fokus til indholdet", async ({ page }) => {
    await openAsManager(page, "/aftener");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Spring til indhold" });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();

    await page.keyboard.press("Enter");
    await expect(page.locator("main#indhold")).toBeFocused();

    // The next Tab stop is the first one in the content, and the sticky header does not hide
    // it (WCAG 2.4.11).
    await page.keyboard.press("Tab");
    const position = await page.evaluate(() => {
      const focused = document.activeElement;
      const header = document.querySelector("header");
      return {
        inMain: focused?.closest("main") != null,
        top: focused?.getBoundingClientRect().top ?? 0,
        headerBottom: header?.getBoundingClientRect().bottom ?? 0,
      };
    });
    expect(position.inMain).toBe(true);
    expect(position.top).toBeGreaterThanOrEqual(position.headerBottom);
  });

  test("topbjælken dækker aldrig fokus, heller ikke når man tabber baglæns", async ({ page }) => {
    // The browser scrolls a focused element just into view – to the top of the window when
    // going back – so the sticky header must not cover that edge (WCAG 2.4.11).
    await openAsManager(page, `/aftener/${DATE}/registrering`);
    let stops = 0;
    while (stops < 150) {
      await page.keyboard.press("Tab");
      if (await page.evaluate(() => document.activeElement === document.body)) break;
      stops += 1;
    }
    expect(stops).toBeGreaterThan(20);

    const covered: string[] = [];
    for (let i = 0; i < stops; i++) {
      await page.keyboard.press("Shift+Tab");
      const hidden = await page.evaluate(focusCoveredByHeader);
      if (hidden) covered.push(hidden);
    }
    expect(covered).toEqual([]);
  });

  test("valgknapperne er én radiogruppe, der betjenes med piletasterne", async ({ page }) => {
    await openAsManager(page, `/aftener/${DATE}/night-report`);
    const group = page.getByRole("radiogroup", { name: "Stemning" });
    const radios = group.getByRole("radio");
    // Nothing is chosen yet, so the first option is the group's only Tab stop.
    await expect(group.locator("[tabindex='0']")).toHaveCount(1);
    await expect(radios.first()).toHaveAttribute("tabindex", "0");

    await radios.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(radios.nth(1)).toBeFocused();
    await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
    await expect(radios.first()).toHaveAttribute("aria-checked", "false");

    // Left from the first option wraps around to the last one.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(radios.last()).toBeFocused();
    await expect(radios.last()).toHaveAttribute("aria-checked", "true");

    // Tab leaves the group, and Shift+Tab comes back to the chosen option.
    await page.keyboard.press("Tab");
    expect(await group.evaluate((element) => element.contains(document.activeElement))).toBe(false);
    await page.keyboard.press("Shift+Tab");
    await expect(radios.last()).toBeFocused();
  });
});
