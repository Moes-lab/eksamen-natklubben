import "server-only";
import { ValidationError } from "./errors";

// Rules for a period of dates (YYYY-MM-DD) shared by the period report, the comparisons, the
// key figures and the search: a period may not end before it starts, and a report covers at
// most MAX_PERIOD_DAYS days, so one call never reads more than about a year of evenings.

export const MAX_PERIOD_DAYS = 366;

/** The number of days from `from` to `to`, both included. */
export function daysInPeriod(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/**
 * 422 if `to` is before `from`. A period without one of its ends is open on that side. `path`
 * names the field of the period's end in the error (e.g. "beforeTo" when a query has two periods).
 */
export function assertPeriodOrder(period: { from?: string; to?: string }, path = "to"): void {
  if (period.from && period.to && period.to < period.from) {
    throw new ValidationError([
      { path, message: "Til-datoen skal være samme dag som eller efter fra-datoen." },
    ]);
  }
}

/** 422 if the period is reversed or longer than MAX_PERIOD_DAYS. */
export function assertBoundedPeriod(period: { from: string; to: string }, path = "to"): void {
  assertPeriodOrder(period, path);
  if (daysInPeriod(period.from, period.to) > MAX_PERIOD_DAYS) {
    throw new ValidationError([{ path, message: `Perioden må højst være ${MAX_PERIOD_DAYS} dage.` }]);
  }
}
