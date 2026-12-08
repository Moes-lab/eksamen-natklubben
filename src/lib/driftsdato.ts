// Driftsdato (business date): the date in Europe/Copenhagen, which changes at 08:00 local
// time, so a cash-up at 05:00 belongs to the evening before (research R-06, FR-004).
// Computed explicitly with Intl and timeZone, so it does not depend on the process' TZ
// (CI runs in UTC).

export const BUSINESS_TIME_ZONE = "Europe/Copenhagen";
export const BUSINESS_DAY_START_HOUR = 8;

const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Adds whole days to a YYYY-MM-DD date (calendar arithmetic, no time zones involved). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/**
 * The business date for an instant. Local hour < 08:00 belongs to the previous date.
 * Uses the local wall clock rather than "instant minus 8 hours", so it stays correct on
 * the days summer and winter time start.
 */
export function driftsdato(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    partsFormat.formatToParts(now).map((p) => [p.type, p.value]),
  ) as Record<"year" | "month" | "day" | "hour", string>;
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  return Number(parts.hour) < BUSINESS_DAY_START_HOUR ? addDays(localDate, -1) : localDate;
}

/** ISO weekday for a YYYY-MM-DD date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return day === 0 ? 7 : day;
}

/** First day of the month for a YYYY-MM-DD date, e.g. 2026-01-30 → 2026-01-01. */
export function monthOf(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}
