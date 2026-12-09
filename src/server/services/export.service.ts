import "server-only";
import { addDays } from "@/lib/driftsdato";
import { weekdayName } from "@/lib/format";
import { expenseCategoryRepository } from "@/server/repositories/expense-category.repository";
import { nextMonth } from "@/server/repositories/fixed-cost.repository";
import { reportRepository, type ReportDay } from "@/server/repositories/report.repository";
import type { SessionUser } from "./auth.service";
import { computePeriodTotals, type DayResult } from "./calc/result";
import { ForbiddenError } from "./errors";
import { dayResults } from "./result.service";

// The month's figures as a CSV file for the monthly accounts (US-10, FR-033, quickstart V11
// step 4). UTF-8 with BOM, semicolon as separator and decimal comma, so the file opens
// correctly in Danish Excel; lines end with CRLF. One line per opening day and a total line
// with the dashboard's totals (computePeriodTotals). The columns for revenue, expenses and
// the share of fixed costs add up exactly to the total line; a missing figure is "mangler".

const BOM = "\uFEFF";
const SEPARATOR = ";";
const LINE_END = "\r\n";
const MISSING = "mangler";

export type MonthlyExport = { filename: string; content: string };

/** øre → kroner with decimal comma and no thousands separator: -980000 → "-9800,00". */
export function csvKroner(ore: number): string {
  const sign = ore < 0 ? "-" : "";
  const abs = Math.abs(ore);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

const amount = (ore: number | null) => (ore === null ? MISSING : csvKroner(ore));

/**
 * A text cell. Text that a spreadsheet would read as a formula gets an apostrophe first (CSV
 * injection), and text with ; " or a line break is quoted, with "" for ".
 */
export function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function assertManager(user: SessionUser) {
  if (user.role !== "manager") throw new ForbiddenError();
}

const sum = (values: readonly number[]) => values.reduce((total, v) => total + v, 0);

/** The evening's expense in the category, 0 when there is none. */
function categoryAmount(result: DayResult, categoryId: number): number {
  return result.expensesByCategory.find((e) => e.category.id === categoryId)?.amountOre ?? 0;
}

export const exportService = {
  /** The CSV file for a month, "YYYY-MM". A month without opening days has a total line of zeros. */
  async monthlyCsv(user: SessionUser, month: string): Promise<MonthlyExport> {
    assertManager(user);
    const from = `${month}-01`;
    const to = addDays(nextMonth(from), -1);
    const [data, categories] = await Promise.all([
      reportRepository.load({ from, to }),
      expenseCategoryRepository.list({ includeHidden: true }),
    ]);
    const rows = dayResults(data);
    const totals = computePeriodTotals(rows.map((r) => r.result));

    // One column per category that can be chosen for an evening, plus any category used in
    // the month (also a hidden one), so the categories always add up to the evening's expenses.
    const used = new Set(rows.flatMap((r) => r.result.expensesByCategory.map((e) => e.category.id)));
    const columns = categories.filter((c) => used.has(c.id) || (c.group !== "fixed" && !c.isHidden));

    const header = [
      "Dato",
      "Ugedag",
      "Events",
      "Entré",
      "Indebar",
      "Udebar",
      "Garderobe",
      "Omsætning i alt",
      ...columns.map((c) => csvText(c.name)),
      "Aftenens udgifter",
      "Dækningsbidrag",
      "Andel faste udgifter",
      "Fuldt resultat",
    ];

    const dayLine = ({ day, result: r }: { day: ReportDay; result: DayResult }) => [
      r.date,
      weekdayName(r.weekday),
      csvText(day.events.map((e) => e.name).join(", ")),
      amount(r.entranceOre),
      amount(r.bar.mainBarOre),
      amount(r.bar.backyardOre),
      amount(r.wardrobeOre),
      amount(r.revenueTotalOre),
      ...columns.map((c) => csvKroner(categoryAmount(r, c.id))),
      csvKroner(r.nightExpensesTotalOre),
      amount(r.contributionOre),
      amount(r.fixedCostShareOre),
      amount(r.fullResultOre),
    ];

    const count = totals.openingDayCount;
    const totalLine = [
      "I alt",
      "",
      `${count} ${count === 1 ? "åbningsdag" : "åbningsdage"}`,
      csvKroner(totals.entranceOre),
      csvKroner(sum(rows.map((r) => r.result.bar.mainBarOre ?? 0))),
      csvKroner(sum(rows.map((r) => r.result.bar.backyardOre ?? 0))),
      csvKroner(totals.wardrobeOre),
      csvKroner(totals.revenueTotalOre),
      ...columns.map((c) => csvKroner(sum(rows.map((r) => categoryAmount(r.result, c.id))))),
      csvKroner(totals.nightExpensesOre),
      csvKroner(totals.contributionOre),
      csvKroner(totals.fixedCostShareOre),
      amount(totals.fullResultOre),
    ];

    const lines = [header, ...rows.map(dayLine), totalLine].map((cells) => cells.join(SEPARATOR));
    return { filename: `natklubben-${month}.csv`, content: BOM + lines.map((line) => line + LINE_END).join("") };
  },
};
