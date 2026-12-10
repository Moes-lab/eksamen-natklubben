import "server-only";
import { monthOf } from "@/lib/driftsdato";
import { goalRepository } from "@/server/repositories/goal.repository";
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
  type GoalTarget,
  type PeriodTotals,
} from "./calc/result";
import { ForbiddenError, NotFoundError } from "./errors";
import { assertBoundedPeriod } from "./period";

// The result of an opening day and the period report behind the dashboard (US-01, US-02,
// US-03, US-11, FR-018–FR-022, FR-037), with the bar's result and the goals of the weekday
// (US-13, US-09, FR-034, FR-032). Only the manager sees results (Å-12). Everything is
// computed from the newest figures and goals at every call (research R-13), so a correction
// shows at once.

export type PeriodFilter = ReportFilter;

export type PeriodDayView = {
  date: string;
  weekday: number;
  nightReport: { updatedAt: string; moodScore: number | null; narrativePreview: string | null } | null;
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
  /** The goals of the weekday that the day is below (US-09, FR-032); [] without goals */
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

function resultFor(day: ReportDay, data: ReportData, goals: readonly GoalTarget[]): DayResult {
  const month = data.months.find((m) => m.month === monthOf(day.date));
  return computeDayResult({
    date: day.date,
    status: day.status,
    revenues: day.revenues,
    guestCounts: day.guestCounts,
    expensesByCategory: day.expensesByCategory,
    month: { totalOre: month?.fixedCostsOre ?? null, openingDayDates: month?.openingDayDates ?? [day.date] },
    goals,
  });
}

/** Each loaded opening day with its result (oldest first); shared with the monthly export. */
export function dayResults(
  data: ReportData,
  goals: readonly GoalTarget[] = [],
): { day: ReportDay; result: DayResult }[] {
  return data.days.map((day) => ({ day, result: resultFor(day, data, goals) }));
}

function toPeriodDay(day: ReportDay, r: DayResult): PeriodDayView {
  return {
    date: r.date,
    weekday: r.weekday,
    events: day.events,
    nightReport: day.nightReport ? { ...day.nightReport, updatedAt: day.nightReport.updatedAt.toISOString() } : null,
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
    belowGoal: r.goals.filter((g) => g.isBelow).map((g) => g.metric),
  };
}

export const resultService = {
  /** Contribution and full result for one opening day, split on line items, and its goals. */
  async getResult(user: SessionUser, date: string): Promise<DayResult> {
    assertManager(user);
    const [data, goals] = await Promise.all([reportRepository.load({ from: date, to: date }), goalRepository.list()]);
    const [day] = data.days;
    if (!day) throw new NotFoundError("Åbningsdagen findes ikke.");
    return resultFor(day, data, goals);
  },

  /** Every opening day in the period (oldest first) with its result, and the totals. */
  async getPeriodReport(user: SessionUser, filter: PeriodFilter): Promise<PeriodReportView> {
    assertManager(user);
    assertBoundedPeriod(filter);

    const [data, goals] = await Promise.all([reportRepository.load(filter), goalRepository.list()]);
    const rows = dayResults(data, goals);
    return {
      from: filter.from,
      to: filter.to,
      days: rows.map(({ day, result }) => toPeriodDay(day, result)),
      totals: computePeriodTotals(rows.map((r) => r.result)),
    };
  },
};
