import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "@/app/api/[[...route]]/_hono";
import { expenseCategories } from "@/server/db/schema";
import {
  call,
  categoryId,
  getDb,
  insertEvent,
  insertExpense,
  insertFixedCost,
  insertOpeningDay,
  insertRevenue,
  loginAs,
  resetDb,
  type ApiResponse,
  type Json,
} from "../support/api";

// US8 (T136): the month's figures as a CSV file for the monthly accounts (US-10, FR-033,
// quickstart V11 step 4): UTF-8 with BOM, semicolons and decimal comma, so it opens correctly
// in Danish Excel; one line per opening day and a total line that matches the dashboard.

type Actor = Awaited<ReturnType<typeof loginAs>>;
let manager: Actor;
let booker: Actor;
let shiftManager: Actor;

const HEADER = [
  "Dato",
  "Ugedag",
  "Events",
  "Entré",
  "Indebar",
  "Udebar",
  "Garderobe",
  "Omsætning i alt",
  "DJ-honorar",
  "Fly",
  "Hotel",
  "Personale",
  "Varekøb bar",
  "Øvrige",
  "Aftenens udgifter",
  "Dækningsbidrag",
  "Andel faste udgifter",
  "Fuldt resultat",
].join(";");

/** January 2026 as in quickstart V5–V6, plus "Varekøb bar" 15.000,00 on 2026-01-17 (V11 step 1). */
async function seedJanuary() {
  const by = manager.user.id;
  await getDb().insert(expenseCategories).values({ name: "Varekøb bar", group: "bar" });

  const d02 = await insertOpeningDay("2026-01-02", { createdBy: by });
  await insertEvent(d02.id, { name: "Klubaften" });
  await insertExpense(d02.id, { categoryName: "Hotel", amountOre: 75000, userId: by });

  const d03 = await insertOpeningDay("2026-01-03", { createdBy: by });
  await insertEvent(d03.id, { name: "Klubaften" });
  await insertRevenue(d03.id, "entrance", 2242000, by);
  await insertRevenue(d03.id, "main_bar", 4469000, by);
  await insertRevenue(d03.id, "backyard", 0, by, "closed");
  await insertRevenue(d03.id, "wardrobe", 594000, by);
  await insertExpense(d03.id, { categoryName: "DJ-honorar", amountOre: 800000, userId: by });
  await insertExpense(d03.id, { categoryName: "Hotel", amountOre: 75000, userId: by });
  await insertExpense(d03.id, { categoryName: "Personale", amountOre: 1200000, userId: by });

  const d17 = await insertOpeningDay("2026-01-17", { createdBy: by });
  await insertEvent(d17.id, { name: "Metalkoncert", type: "early_event" });
  await insertEvent(d17.id, { name: "Klubaften" });
  await insertRevenue(d17.id, "entrance", 2452000, by);
  await insertRevenue(d17.id, "main_bar", 5142525, by);
  await insertRevenue(d17.id, "backyard", 1148500, by);
  await insertRevenue(d17.id, "wardrobe", 582000, by);
  await insertExpense(d17.id, { categoryName: "Varekøb bar", amountOre: 1500000, userId: by });

  const d24 = await insertOpeningDay("2026-01-24", { createdBy: by });
  await insertEvent(d24.id, { name: "Klubaften" });
  await insertRevenue(d24.id, "entrance", 400000, by);
  await insertRevenue(d24.id, "main_bar", 650000, by);
  await insertRevenue(d24.id, "backyard", 0, by, "closed");
  await insertRevenue(d24.id, "wardrobe", 70000, by);
  await insertExpense(d24.id, { categoryName: "Personale", amountOre: 900000, userId: by });

  const d30 = await insertOpeningDay("2026-01-30", { createdBy: by });
  await insertEvent(d30.id, { name: "Klubaften" });
  await insertRevenue(d30.id, "entrance", 2605000, by);
  await insertRevenue(d30.id, "main_bar", 4450700, by);
  await insertRevenue(d30.id, "backyard", 722500, by);
  await insertRevenue(d30.id, "wardrobe", null, by);

  await insertFixedCost("2026-01-01", { amountOre: 6000000, userId: by });
}

beforeEach(async () => {
  await resetDb();
  manager = await loginAs("manager");
  booker = await loginAs("booker");
  shiftManager = await loginAs("shift_manager");
  await seedJanuary();
});

/** Checks the status and returns the body. */
async function ok(response: Promise<ApiResponse>, status = 200): Promise<Json> {
  const res = await response;
  expect(res.status, `${status} expected: ${JSON.stringify(res.body)}`).toBe(status);
  return res.body;
}

/** The raw file: Response.text() would drop the BOM, so the bytes are decoded with ignoreBOM. */
async function exportMonth(month: string | null, actor: Actor = manager) {
  const query = month === null ? "" : `?month=${month}`;
  const res = await app.request(`http://localhost/api/v1/reports/monthly-export${query}`, {
    headers: { Cookie: actor.cookie },
  });
  const bytes = new Uint8Array(await res.arrayBuffer());
  return {
    status: res.status,
    headers: res.headers,
    bytes,
    text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes),
  };
}

/** The lines without the BOM and the CRLF after the last line. */
function linesOf(text: string): string[] {
  expect(text.startsWith("﻿")).toBe(true);
  expect(text.endsWith("\r\n")).toBe(true);
  return text.slice(1, -2).split("\r\n");
}

/** One CSV line with ; as separator and "" for a quote inside a quoted cell. */
function cellsOf(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";") {
      cells.push(cell);
      cell = "";
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

/** "-9800,00" → -980000; "mangler" → null */
function toOre(cell: string): number | null {
  if (cell === "mangler") return null;
  const match = /^(-?)(\d+),(\d{2})$/.exec(cell);
  if (!match) throw new Error(`Not an amount: ${cell}`);
  const ore = Number(match[2]) * 100 + Number(match[3]);
  return match[1] ? -ore : ore;
}

async function tableOf(month: string) {
  const file = await exportMonth(month);
  expect(file.status).toBe(200);
  const [header, ...rest] = linesOf(file.text).map(cellsOf);
  return { header, days: rest.slice(0, -1), total: rest[rest.length - 1] };
}

describe("exportMonth (quickstart V11 step 4)", () => {
  it("gives natklubben-2026-01.csv as UTF-8 with BOM, so æøå open correctly", async () => {
    const file = await exportMonth("2026-01");

    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(file.headers.get("content-disposition")).toBe('attachment; filename="natklubben-2026-01.csv"');
    expect([...file.bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(file.text).toContain("Dækningsbidrag");
    expect(file.text).toContain("Øvrige");
    expect(file.text).toContain("lørdag");
  });

  it("has one line per opening day and a total line, with semicolons and decimal comma", async () => {
    expect(linesOf((await exportMonth("2026-01")).text)).toEqual([
      HEADER,
      "2026-01-02;fredag;Klubaften;mangler;mangler;mangler;mangler;mangler;0,00;0,00;750,00;0,00;0,00;0,00;750,00;mangler;12000,00;mangler",
      "2026-01-03;lørdag;Klubaften;22420,00;44690,00;0,00;5940,00;73050,00;8000,00;0,00;750,00;12000,00;0,00;0,00;20750,00;52300,00;12000,00;40300,00",
      "2026-01-17;lørdag;Metalkoncert, Klubaften;24520,00;51425,25;11485,00;5820,00;93250,25;0,00;0,00;0,00;0,00;15000,00;0,00;15000,00;78250,25;12000,00;66250,25",
      "2026-01-24;lørdag;Klubaften;4000,00;6500,00;0,00;700,00;11200,00;0,00;0,00;0,00;9000,00;0,00;0,00;9000,00;2200,00;12000,00;-9800,00",
      "2026-01-30;fredag;Klubaften;26050,00;44507,00;7225,00;mangler;77782,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;77782,00;12000,00;65782,00",
      "I alt;;5 åbningsdage;76990,00;147122,25;18710,00;12460,00;255282,25;8000,00;0,00;1500,00;21000,00;15000,00;0,00;45500,00;209782,25;60000,00;149782,25",
    ]);
  });

  it("the total line equals the dashboard's totals for the month", async () => {
    const { header, total } = await tableOf("2026-01");
    const amount = (column: string) => toOre(total[header.indexOf(column)]);
    const { totals } = await ok(
      call("GET", "/reports/period?from=2026-01-01&to=2026-01-31", { cookie: manager.cookie }),
    );

    expect(total[2]).toBe(`${totals.openingDayCount} åbningsdage`);
    expect(amount("Entré")).toBe(totals.entranceOre);
    expect(amount("Indebar")! + amount("Udebar")!).toBe(totals.barOre);
    expect(amount("Garderobe")).toBe(totals.wardrobeOre);
    expect(amount("Omsætning i alt")).toBe(totals.revenueTotalOre);
    expect(amount("Aftenens udgifter")).toBe(totals.nightExpensesOre);
    expect(amount("Dækningsbidrag")).toBe(totals.contributionOre);
    expect(amount("Andel faste udgifter")).toBe(totals.fixedCostShareOre);
    expect(amount("Fuldt resultat")).toBe(totals.fullResultOre);
  });

  it("the columns for revenue, expenses and the share of fixed costs add up exactly to the total line", async () => {
    const { header, days, total } = await tableOf("2026-01");
    const first = header.indexOf("Entré");
    const expensesColumn = header.indexOf("Aftenens udgifter");
    const summed = [...header.slice(first, expensesColumn + 1), "Andel faste udgifter"];

    for (const column of summed) {
      const i = header.indexOf(column);
      const sum = days.reduce((s, row) => s + (toOre(row[i]) ?? 0), 0);
      expect(sum, column).toBe(toOre(total[i]));
    }
    // On every line the categories add up to the evening's expenses.
    const categories = header.slice(header.indexOf("Omsætning i alt") + 1, expensesColumn);
    for (const row of [...days, total]) {
      const sum = categories.reduce((s, column) => s + toOre(row[header.indexOf(column)])!, 0);
      expect(sum, row[0]).toBe(toOre(row[expensesColumn]));
    }
  });

  it("has a column for each visible category and each category used in the month, never fixed costs", async () => {
    const by = manager.user.id;
    await getDb()
      .update(expenseCategories)
      .set({ isHidden: true })
      .where(eq(expenseCategories.id, await categoryId("Fly")));
    await getDb().insert(expenseCategories).values({ name: "Gammel bar", group: "bar", isHidden: true });
    const day = await insertOpeningDay("2026-01-31", { createdBy: by });
    await insertExpense(day.id, { categoryName: "Gammel bar", amountOre: 10000, userId: by });

    const { header } = await tableOf("2026-01");
    expect(header.slice(header.indexOf("Omsætning i alt") + 1, header.indexOf("Aftenens udgifter"))).toEqual([
      "DJ-honorar",
      "Hotel",
      "Personale",
      "Gammel bar",
      "Varekøb bar",
      "Øvrige",
    ]);
    expect(header).not.toContain("Husleje");
  });

  it('quotes text with ; or " and neutralises text that a spreadsheet would read as a formula', async () => {
    const by = manager.user.id;
    const d06 = await insertOpeningDay("2026-02-06", { createdBy: by });
    await insertEvent(d06.id, { name: 'Fest; "VIP"' });
    const d13 = await insertOpeningDay("2026-02-13", { createdBy: by });
    await insertEvent(d13.id, { name: "=1+1" });

    const file = await exportMonth("2026-02");
    expect(file.text).toContain('\r\n2026-02-06;fredag;"Fest; ""VIP""";mangler;');
    expect(file.text).toContain("\r\n2026-02-13;fredag;'=1+1;mangler;");

    const { header, days } = await tableOf("2026-02");
    expect(days.map((row) => row[2])).toEqual(['Fest; "VIP"', "'=1+1"]);
    expect(days.every((row) => row.length === header.length)).toBe(true);
    // February has no fixed costs: the share and the full result are missing, never 0.
    expect(days.map((row) => row.slice(-2))).toEqual([
      ["mangler", "mangler"],
      ["mangler", "mangler"],
    ]);
  });

  it("a month without opening days has the header and a total line of zeros", async () => {
    const lines = linesOf((await exportMonth("2026-03")).text);
    expect(lines).toEqual([HEADER, ["I alt", "", "0 åbningsdage", ...Array(15).fill("0,00")].join(";")]);
  });

  it("is only for the manager and needs a month as YYYY-MM", async () => {
    for (const actor of [booker, shiftManager]) {
      expect((await exportMonth("2026-01", actor)).status).toBe(403);
    }
    for (const month of ["2026-13", "2026-1", "januar", null]) {
      expect((await exportMonth(month)).status, String(month)).toBe(422);
    }
  });
});
