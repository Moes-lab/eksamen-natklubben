import "server-only";
import { monthOf } from "@/lib/driftsdato";
import {
  reportRepository,
  type ReportData,
  type ReportDay,
  type ReportFilter,
} from "@/server/repositories/report.repository";
import type { SessionUser } from "./auth.service";
import {
  computeDayResult,
  computePeriodTotals,
  type DayResult,
  type GoalMetric,
  type PeriodTotals,
} from "./calc/result";
import { ForbiddenError, NotFoundError, ValidationError } from "./errors";

// The result of an opening day and the period report behind the dashboard (US-01, US-02,
// US-03, US-11, FR-018–FR-022, FR-037). Only the manager sees results (Å-12). Everything is
// computed from the newest figures at every call (research R-13), so a correction shows at
// once.

export const MAX_PERIOD_DAYS = 366;

export type PeriodFilter = ReportFilter;

export type PeriodDayView = {
  date: string;
  weekday: number;
  events: ReportDay["events"];
  specialCondition: ReportDay["specialCondition"];
  isProvisional: boolean;
  entranceOre: number | null;
  barOre: number | null;
  wardrobeOre: number | null;
  revenueTotalOre: number | null;
  nightExpensesOre: number;
  fixedCostShareOre: number | null;
  contributionOre: number | null;
  fullResultOre: number | null;
  isLoss: boolean;
  payingGuests: number | null;
  totalGuests: number | null;
  barPerPayingGuestOre: number | null;
  barPerGuestOre: number | null;
  /** Goals come with US8 (task T141) */
  belowGoal: GoalMetric[];
};

export type PeriodReportView = {
  from: string;
  to: string;
  days: PeriodDayView[];
  totals: PeriodTotals;
};

function assertManager(user: SessionUser) {
  if (user.role !== "manager") throw new ForbiddenError();
}

/** The number of days from `from` to `to`, both included. */
function daysInPeriod(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

function resultFor(day: ReportDay, data: ReportData): DayResult {
  const month = data.months.find((m) => m.month === monthOf(day.date));
  return computeDayResult({
    date: day.date,
    status: day.status,
    revenues: day.revenues,
    guestCounts: day.guestCounts,
    expensesByCategory: day.expensesByCategory,
    month: { totalOre: month?.fixedCostsOre ?? null, openingDayDates: month?.openingDayDates ?? [day.date] },
  });
}

function toPeriodDay(day: ReportDay, r: DayResult): PeriodDayView {
  return {
    date: r.date,
    weekday: r.weekday,
    events: day.events,
    specialCondition: day.specialCondition,
    isProvisional: r.isProvisional,
    entranceOre: r.entranceOre,
    barOre: r.bar.barSalesOre,
    wardrobeOre: r.wardrobeOre,
    revenueTotalOre: r.revenueTotalOre,
    nightExpensesOre: r.nightExpensesTotalOre,
    fixedCostShareOre: r.fixedCostShareOre,
    contributionOre: r.contributionOre,
    fullResultOre: r.fullResultOre,
    isLoss: r.isLoss,
    payingGuests: r.payingGuests,
    totalGuests: r.totalGuests,
    barPerPayingGuestOre: r.bar.perPayingGuestOre,
    barPerGuestOre: r.bar.perGuestOre,
    belowGoal: [],
  };
}

export const resultService = {
  /** Contribution and full result for one opening day, split on line items. */
  async getResult(user: SessionUser, date: string): Promise<DayResult> {
    assertManager(user);
    const data = await reportRepository.load({ from: date, to: date });
    const [day] = data.days;
    if (!day) throw new NotFoundError("Åbningsdagen findes ikke.");
    return resultFor(day, data);
  },

  /** Every opening day in the period (oldest first) with its result, and the totals. */
  async getPeriodReport(user: SessionUser, filter: PeriodFilter): Promise<PeriodReportView> {
    assertManager(user);
    if (filter.to < filter.from) {
      throw new ValidationError([
        { path: "to", message: "Til-datoen skal være samme dag som eller efter fra-datoen." },
      ]);
    }
    if (daysInPeriod(filter.from, filter.to) > MAX_PERIOD_DAYS) {
      throw new ValidationError([{ path: "to", message: `Perioden må højst være ${MAX_PERIOD_DAYS} dage.` }]);
    }

    const data = await reportRepository.load(filter);
    const rows = data.days.map((day) => ({ day, result: resultFor(day, data) }));
    return {
      from: filter.from,
      to: filter.to,
      days: rows.map(({ day, result }) => toPeriodDay(day, result)),
      totals: computePeriodTotals(rows.map((r) => r.result)),
    };
  },
};
