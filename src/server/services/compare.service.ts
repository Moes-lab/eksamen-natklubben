import "server-only";
import { driftsdato, isoWeekday } from "@/lib/driftsdato";
import { expenseRepository } from "@/server/repositories/expense.repository";
import { openingDayRepository } from "@/server/repositories/opening-day.repository";
import { organizerRepository } from "@/server/repositories/organizer.repository";
import { revenueTotal } from "./calc/day-summary";
import { averageOneDecimal, averageOre, perGuest, shareThreeDecimals } from "./calc/ratios";
import { ValidationError } from "./errors";
import { assertBoundedPeriod } from "./period";
import { nightFigures, type EventBrief, type NightFigures } from "./stats.service";

// Comparisons of evenings (data-model.md, Beregnede værdier). Ratios are only computed when every
// input exists and the denominator is not 0, and averages use the evenings where the figure exists.
// - compareNights: evenings side by side on the same weekday and/or per organizer, oldest first
//   (US-24, FR-026, FR-028).
// - compareBeforeAfter: one weekday in two periods, before and after a change (US-04, FR-027).
// - getStaffingReport: earlier comparable evenings with guests, bar sales and the staff expense as
//   a basis for staffing (US-12, FR-029).
// Evenings with a special condition can be left out of all three (FR-028).

export type CompareInput = {
  from: string;
  to: string;
  weekday?: number;
  organizerId?: number;
  excludeSpecial?: boolean;
};

/** CompareNight in contracts/openapi.yaml. */
export type CompareNight = Omit<NightFigures, "doorAndBarOre" | "nightReportExists"> & {
  weekday: number;
  barPerPayingGuestOre: number | null;
  barPerGuestOre: number | null;
};

/** CompareReport in contracts/openapi.yaml. */
export type CompareReport = {
  from: string;
  to: string;
  weekday: number | null;
  organizerId: number | null;
  excludeSpecial: boolean;
  nights: CompareNight[];
};

export type BeforeAfterInput = {
  /** ISO weekday 1–7 */
  weekday: number;
  beforeFrom: string;
  beforeTo: string;
  afterFrom: string;
  afterTo: string;
  excludeSpecial?: boolean;
};

/** PeriodStats in contracts/openapi.yaml. */
export type PeriodStats = {
  from: string;
  to: string;
  nightCount: number;
  avgPayingGuests: number | null;
  avgTotalGuests: number | null;
  avgDoorAndBarRevenueOre: number | null;
  /** The entrance prices of the period's evenings, each once, in date order */
  entrancePricesOre: number[];
};

/** BeforeAfterReport in contracts/openapi.yaml. */
export type BeforeAfterReport = {
  weekday: number;
  excludeSpecial: boolean;
  before: PeriodStats;
  after: PeriodStats;
};

/** StaffingNight in contracts/openapi.yaml. */
export type StaffingNight = {
  date: string;
  weekday: number;
  events: EventBrief[];
  /** Shown with the evening (FR-006) */
  specialCondition: NightFigures["specialCondition"];
  totalGuests: number | null;
  barSalesOre: number | null;
  revenueTotalOre: number | null;
  /** Σ expenses in the group `staff`; 0 when there are none */
  staffCostOre: number;
  /** staffCostOre / revenueTotalOre with three decimals; null without revenue or with 0 */
  staffCostShare: number | null;
};

/** StaffingReport in contracts/openapi.yaml. */
export type StaffingReport = Omit<CompareReport, "nights"> & { nights: StaffingNight[] };

async function validate(input: CompareInput): Promise<void> {
  if (input.weekday === undefined && input.organizerId === undefined) {
    throw new ValidationError([{ path: "weekday", message: "Vælg en ugedag, en arrangør eller begge." }]);
  }
  assertBoundedPeriod(input);
  if (input.organizerId !== undefined && !(await organizerRepository.findById(input.organizerId))) {
    throw new ValidationError([{ path: "organizerId", message: "Arrangøren findes ikke." }]);
  }
}

/**
 * The evenings on the weekday in one period. Only evenings up to the driftsdato count: a planned
 * evening has no figures yet, and counting it would lower the averages' basis without a trace.
 */
async function periodStats(
  period: { from: string; to: string },
  input: BeforeAfterInput,
  maxDate: string,
): Promise<PeriodStats> {
  const days = await openingDayRepository.list(
    { ...period, weekday: input.weekday, excludeSpecial: input.excludeSpecial, maxDate },
    "asc",
  );
  const nights = days.map(nightFigures);
  const prices = days.map((d) => d.entrancePriceOre).filter((price): price is number => price !== null);
  return {
    from: period.from,
    to: period.to,
    nightCount: nights.length,
    avgPayingGuests: averageOneDecimal(nights.map((n) => n.payingGuests)),
    avgTotalGuests: averageOneDecimal(nights.map((n) => n.totalGuests)),
    avgDoorAndBarRevenueOre: averageOre(nights.map((n) => n.doorAndBarOre)),
    entrancePricesOre: [...new Set(prices)],
  };
}

export const compareService = {
  async compareNights(input: CompareInput): Promise<CompareReport> {
    await validate(input);
    const days = await openingDayRepository.list(
      {
        from: input.from,
        to: input.to,
        weekday: input.weekday,
        organizerId: input.organizerId,
        excludeSpecial: input.excludeSpecial,
      },
      "asc",
    );

    return {
      from: input.from,
      to: input.to,
      weekday: input.weekday ?? null,
      organizerId: input.organizerId ?? null,
      excludeSpecial: input.excludeSpecial ?? false,
      nights: days.map((day) => {
        const n = nightFigures(day);
        return {
          date: n.date,
          weekday: isoWeekday(n.date),
          events: n.events,
          specialCondition: n.specialCondition,
          payingGuests: n.payingGuests,
          totalGuests: n.totalGuests,
          entranceOre: n.entranceOre,
          barOre: n.barOre,
          barPerPayingGuestOre: perGuest(n.barOre, n.payingGuests),
          barPerGuestOre: perGuest(n.barOre, n.totalGuests),
        };
      }),
    };
  },

  /** The weekday before and after a change. The periods may not overlap. */
  async compareBeforeAfter(input: BeforeAfterInput): Promise<BeforeAfterReport> {
    assertBoundedPeriod({ from: input.beforeFrom, to: input.beforeTo }, "beforeTo");
    assertBoundedPeriod({ from: input.afterFrom, to: input.afterTo }, "afterTo");
    if (input.afterFrom <= input.beforeTo) {
      throw new ValidationError([
        { path: "afterFrom", message: "Perioden efter skal begynde efter perioden før." },
      ]);
    }

    const maxDate = driftsdato();
    const [before, after] = await Promise.all([
      periodStats({ from: input.beforeFrom, to: input.beforeTo }, input, maxDate),
      periodStats({ from: input.afterFrom, to: input.afterTo }, input, maxDate),
    ]);
    return { weekday: input.weekday, excludeSpecial: input.excludeSpecial ?? false, before, after };
  },

  /**
   * Earlier evenings on the weekday and/or with the organizer, oldest first, with the staff
   * expense and its share of the revenue. Like the key figures, only evenings up to the
   * driftsdato count: a planned evening has neither revenue nor staff expense yet.
   */
  async getStaffingReport(input: CompareInput): Promise<StaffingReport> {
    await validate(input);
    const days = await openingDayRepository.list(
      {
        from: input.from,
        to: input.to,
        weekday: input.weekday,
        organizerId: input.organizerId,
        excludeSpecial: input.excludeSpecial,
        maxDate: driftsdato(),
      },
      "asc",
    );
    const staff = await expenseRepository.totalsByDay(
      days.map((d) => d.id),
      "staff",
    );

    return {
      from: input.from,
      to: input.to,
      weekday: input.weekday ?? null,
      organizerId: input.organizerId ?? null,
      excludeSpecial: input.excludeSpecial ?? false,
      nights: days.map((day) => {
        const n = nightFigures(day);
        const revenueTotalOre = revenueTotal(day.revenues).totalOre;
        const staffCostOre = staff.get(day.id) ?? 0;
        return {
          date: day.date,
          weekday: isoWeekday(day.date),
          events: n.events,
          specialCondition: n.specialCondition,
          totalGuests: n.totalGuests,
          barSalesOre: n.barOre,
          revenueTotalOre,
          staffCostOre,
          staffCostShare: shareThreeDecimals(staffCostOre, revenueTotalOre),
        };
      }),
    };
  },
};
