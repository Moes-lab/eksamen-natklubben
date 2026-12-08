import "server-only";
import { isoWeekday } from "@/lib/driftsdato";
import type { ExpenseGroup } from "@/server/repositories/expense.repository";
import type { MissingItem } from "../errors";
import { splitEvenly } from "./allocation";
import {
  REVENUE_SOURCES,
  guestTotal,
  revenueAmount,
  revenueTotal,
  type GuestCountsLike,
  type RevenueLike,
  type RevenueSourceKey,
} from "./day-summary";
import { barSales, perGuest, percentShare } from "./ratios";

// The result of an opening day and the totals of a period (data-model.md, Beregnede
// værdier, Foreløbigt resultat and Periodens totaler). Pure functions: amounts are integers
// in øre, and null means "mangler" – never 0.

export type RevenueRow = RevenueLike & { missingReason: string | null };

export type CategoryTotal = {
  category: { id: number; name: string; group: ExpenseGroup };
  amountOre: number;
};

/** The month's fixed costs and all its opening days (independent of any filter). */
export type MonthFixedCosts = {
  /** Σ fixed costs for the month; null when none are registered */
  totalOre: number | null;
  openingDayDates: readonly string[];
};

export type DayResultInput = {
  date: string;
  status: "planned" | "closed";
  revenues: readonly RevenueRow[];
  guestCounts: GuestCountsLike | null;
  /** The sum per category, in the order they are shown */
  expensesByCategory: readonly CategoryTotal[];
  month: MonthFixedCosts;
};

export type RevenueLine = {
  source: RevenueSourceKey;
  status: "not_registered" | RevenueLike["status"];
  amountOre: number | null;
};

export type BarFigures = {
  mainBarOre: number | null;
  backyardOre: number | null;
  barSalesOre: number | null;
  perPayingGuestOre: number | null;
  perGuestOre: number | null;
  /** Bar expenses and the bar's result come with US8 (FR-034, task T142) */
  barExpensesOre: number | null;
  barResultOre: number | null;
};

export type GoalMetric = "paying_guests" | "contribution" | "full_result";
export type GoalStatus = { metric: GoalMetric; target: number; actual: number | null; isBelow: boolean };

export type DayResult = {
  date: string;
  weekday: number;
  status: "planned" | "closed";
  isProvisional: boolean;
  missing: MissingItem[];
  revenues: RevenueLine[];
  revenueTotalOre: number | null;
  entranceOre: number | null;
  wardrobeOre: number | null;
  expensesByCategory: CategoryTotal[];
  nightExpensesTotalOre: number;
  staffExpensesOre: number;
  /** Staff expense as a percentage of the revenue with one decimal, e.g. 16.4 */
  staffSharePercent: number | null;
  contributionOre: number | null;
  fixedCostShareOre: number | null;
  fullResultOre: number | null;
  isLoss: boolean;
  payingGuests: number | null;
  totalGuests: number | null;
  bar: BarFigures;
  /** Goals come with US8 (task T141) */
  goals: GoalStatus[];
};

export type PeriodTotals = {
  openingDayCount: number;
  provisionalDayCount: number;
  lossDayCount: number;
  entranceOre: number;
  barOre: number;
  wardrobeOre: number;
  revenueTotalOre: number;
  nightExpensesOre: number;
  fixedCostShareOre: number;
  contributionOre: number;
  /** null when a day misses fixed costs */
  fullResultOre: number | null;
  payingGuests: number;
  totalGuests: number;
  barPerPayingGuestOre: number | null;
  barPerGuestOre: number | null;
};

const SOURCE_LABELS: Record<RevenueSourceKey, string> = {
  entrance: "Entré",
  main_bar: "Indebar",
  backyard: "Udebar",
  wardrobe: "Garderobe",
};

const MONTH_NAMES = [
  "januar",
  "februar",
  "marts",
  "april",
  "maj",
  "juni",
  "juli",
  "august",
  "september",
  "oktober",
  "november",
  "december",
];

/** "2026-01-03" → "januar 2026" */
function monthLabel(isoDate: string): string {
  return `${MONTH_NAMES[Number(isoDate.slice(5, 7)) - 1]} ${isoDate.slice(0, 4)}`;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLocaleLowerCase("da-DK") + text.slice(1);
}

const sum = (values: readonly number[]) => values.reduce((total, v) => total + v, 0);

/**
 * The day's share of the month's fixed costs: the total split evenly on the month's opening
 * days sorted by date, where the first days get 1 øre extra (data-model.md, Andel af faste
 * udgifter). null when the month has no fixed costs.
 */
export function fixedCostShare(date: string, month: MonthFixedCosts): number | null {
  if (month.totalOre === null) return null;
  const dates = [...new Set([...month.openingDayDates, date])].sort();
  return splitEvenly(month.totalOre, dates.length)[dates.indexOf(date)];
}

/** All four sources in fixed order; a source without a row is "not_registered". */
function revenueLines(revenues: readonly RevenueRow[]): RevenueLine[] {
  return REVENUE_SOURCES.map((source) => {
    const row = revenues.find((r) => r.source === source);
    if (!row) return { source, status: "not_registered", amountOre: null };
    return { source, status: row.status, amountOre: row.status === "closed" ? 0 : row.amountOre };
  });
}

/**
 * What is missing: revenue sources (they make the result provisional), the staff expense
 * (also provisional) and the month's fixed costs (only the full result is missing).
 */
function missingItems(input: DayResultInput, hasStaffExpense: boolean): MissingItem[] {
  const items: MissingItem[] = [];
  for (const source of REVENUE_SOURCES) {
    const row = input.revenues.find((r) => r.source === source);
    const label = SOURCE_LABELS[source];
    if (!row) {
      items.push({ code: "revenue_not_registered", label: `${label}: ikke registreret`, source, blocksClosing: true });
    } else if (row.status === "missing") {
      const reason = row.missingReason?.trim();
      items.push({
        code: "revenue_missing",
        label: reason ? `${label}: mangler (${lowerFirst(reason)})` : `${label}: mangler`,
        source,
        blocksClosing: false,
      });
    }
  }
  if (!hasStaffExpense) {
    items.push({ code: "no_staff_expense", label: "Personaleudgift: ikke registreret", blocksClosing: false });
  }
  if (input.month.totalOre === null) {
    items.push({
      code: "fixed_costs_not_registered",
      label: `Faste udgifter for ${monthLabel(input.date)}: ikke registreret`,
      blocksClosing: false,
    });
  }
  return items;
}

/** The result of one opening day, computed from the newest figures (research R-13). */
export function computeDayResult(input: DayResultInput): DayResult {
  const revenue = revenueTotal(input.revenues);
  const expensesByCategory = input.expensesByCategory.map((e) => ({
    category: { ...e.category },
    amountOre: e.amountOre,
  }));
  const nightExpensesTotalOre = sum(expensesByCategory.map((e) => e.amountOre));
  const staffRows = expensesByCategory.filter((e) => e.category.group === "staff");
  const staffExpensesOre = sum(staffRows.map((e) => e.amountOre));
  const hasStaffExpense = staffRows.length > 0;

  const contributionOre = revenue.totalOre === null ? null : revenue.totalOre - nightExpensesTotalOre;
  const fixedCostShareOre = fixedCostShare(input.date, input.month);
  const fullResultOre =
    contributionOre === null || fixedCostShareOre === null ? null : contributionOre - fixedCostShareOre;
  const isLoss = fullResultOre !== null ? fullResultOre < 0 : contributionOre !== null && contributionOre < 0;

  const mainBarOre = revenueAmount(input.revenues, "main_bar");
  const backyardOre = revenueAmount(input.revenues, "backyard");
  const barSalesOre = barSales(mainBarOre, backyardOre);
  const payingGuests = input.guestCounts?.paying ?? null;
  const totalGuests = guestTotal(input.guestCounts);

  return {
    date: input.date,
    weekday: isoWeekday(input.date),
    status: input.status,
    isProvisional: revenue.isProvisional || !hasStaffExpense,
    missing: missingItems(input, hasStaffExpense),
    revenues: revenueLines(input.revenues),
    revenueTotalOre: revenue.totalOre,
    entranceOre: revenueAmount(input.revenues, "entrance"),
    wardrobeOre: revenueAmount(input.revenues, "wardrobe"),
    expensesByCategory,
    nightExpensesTotalOre,
    staffExpensesOre,
    staffSharePercent: percentShare(staffExpensesOre, revenue.totalOre),
    contributionOre,
    fixedCostShareOre,
    fullResultOre,
    isLoss,
    payingGuests,
    totalGuests,
    bar: {
      mainBarOre,
      backyardOre,
      barSalesOre,
      perPayingGuestOre: perGuest(barSalesOre, payingGuests),
      perGuestOre: perGuest(barSalesOre, totalGuests),
      barExpensesOre: null,
      barResultOre: null,
    },
    goals: [],
  };
}

/**
 * The totals of a period (data-model.md, Periodens totaler): revenue, the evenings'
 * expenses and the fixed-cost shares are summed with the available values, so expenses on a
 * day without revenue still count. contribution = revenue − expenses and full result =
 * contribution − shares; the full result is missing if a day misses fixed costs. Bar sales
 * per guest only use the days where both bar sales and the guest count exist.
 */
export function computePeriodTotals(days: readonly DayResult[]): PeriodTotals {
  const totals = {
    entranceOre: 0,
    barOre: 0,
    wardrobeOre: 0,
    revenueTotalOre: 0,
    nightExpensesOre: 0,
    fixedCostShareOre: 0,
    payingGuests: 0,
    totalGuests: 0,
  };
  const perPaying = { barOre: 0, guests: 0 };
  const perAll = { barOre: 0, guests: 0 };
  let missingShare = false;

  for (const d of days) {
    totals.entranceOre += d.entranceOre ?? 0;
    totals.barOre += (d.bar.mainBarOre ?? 0) + (d.bar.backyardOre ?? 0);
    totals.wardrobeOre += d.wardrobeOre ?? 0;
    totals.revenueTotalOre += d.revenueTotalOre ?? 0;
    totals.nightExpensesOre += d.nightExpensesTotalOre;
    if (d.fixedCostShareOre === null) missingShare = true;
    else totals.fixedCostShareOre += d.fixedCostShareOre;
    totals.payingGuests += d.payingGuests ?? 0;
    totals.totalGuests += d.totalGuests ?? 0;
    if (d.bar.barSalesOre !== null && d.payingGuests !== null) {
      perPaying.barOre += d.bar.barSalesOre;
      perPaying.guests += d.payingGuests;
    }
    if (d.bar.barSalesOre !== null && d.totalGuests !== null) {
      perAll.barOre += d.bar.barSalesOre;
      perAll.guests += d.totalGuests;
    }
  }

  const contributionOre = totals.revenueTotalOre - totals.nightExpensesOre;
  return {
    openingDayCount: days.length,
    provisionalDayCount: days.filter((d) => d.isProvisional).length,
    lossDayCount: days.filter((d) => d.isLoss).length,
    entranceOre: totals.entranceOre,
    barOre: totals.barOre,
    wardrobeOre: totals.wardrobeOre,
    revenueTotalOre: totals.revenueTotalOre,
    nightExpensesOre: totals.nightExpensesOre,
    fixedCostShareOre: totals.fixedCostShareOre,
    contributionOre,
    fullResultOre: missingShare ? null : contributionOre - totals.fixedCostShareOre,
    payingGuests: totals.payingGuests,
    totalGuests: totals.totalGuests,
    barPerPayingGuestOre: perGuest(perPaying.barOre, perPaying.guests),
    barPerGuestOre: perGuest(perAll.barOre, perAll.guests),
  };
}
