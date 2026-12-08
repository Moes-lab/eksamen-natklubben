import { isoWeekday } from "./driftsdato";

/** Suggested age limit for a date (FR-004): Friday and Saturday 21, otherwise 18. */
export function suggestAgeLimit(isoDate: string): number {
  const weekday = isoWeekday(isoDate);
  return weekday === 5 || weekday === 6 ? 21 : 18;
}
