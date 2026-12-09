import { BUSINESS_TIME_ZONE } from "./driftsdato";

// Danish display formats shared by the result panel, the dashboard and the fixed costs.
// Amounts are formatted by money.ts; this file covers dates, counts and labels.

export const WEEKDAYS = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"] as const;

export const MONTHS = [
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
] as const;

export const EVENT_TYPE_LABELS = {
  club_night: "Klubaften",
  early_event: "Early event",
  concert: "Koncert",
  other: "Andet",
} as const;

/** data-model.md, opening_days.special_condition */
export const SPECIAL_CONDITION_LABELS = {
  school_holiday: "Skoleferie",
  public_holiday: "Helligdag",
  private_event: "Firmafest",
  other: "Særligt forhold",
} as const;

/** data-model.md, djs.origin */
export const DJ_ORIGIN_LABELS = {
  local: "Lokal",
  international: "International",
} as const;

/** data-model.md, expense_categories.group */
export const EXPENSE_GROUP_LABELS = {
  artist: "Artist",
  staff: "Personale",
  bar: "Bar",
  other: "Øvrige",
  fixed: "Faste udgifter",
} as const;

/** data-model.md, goals.metric – lower case, so it also fits inside a sentence */
export const GOAL_METRIC_LABELS = {
  paying_guests: "betalende gæster",
  contribution: "dækningsbidrag",
  full_result: "fuldt resultat",
} as const;

/** 2026-12-05 → 05.12.2026 */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

/** 2026-12-05 → 05.12 (chart axes) */
export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}.${m}`;
}

/** ISO weekday 1–7 → "mandag" … "søndag" */
export function weekdayName(weekday: number): string {
  return WEEKDAYS[weekday - 1] ?? "";
}

/** "lørdag" → "Lørdag", for a word that starts a line or a heading. */
export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("da-DK") + text.slice(1);
}

/** 2026-01 → "januar 2026" */
export function formatMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split("-");
  return `${MONTHS[Number(m) - 1] ?? m} ${y}`;
}

const timestampFormat = new Intl.DateTimeFormat("da-DK", {
  timeZone: BUSINESS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A point in time in Danish time: 2026-12-09T13:03:00Z → "09.12.2026 kl. 14.03" */
export function formatTimestamp(value: string | Date): string {
  const parts = Object.fromEntries(timestampFormat.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return `${parts.day}.${parts.month}.${parts.year} kl. ${parts.hour}.${parts.minute}`;
}

const countFormat = new Intl.NumberFormat("da-DK");

/** 1234 → "1.234" */
export function formatCount(n: number): string {
  return countFormat.format(n);
}

const oneDecimalFormat = new Intl.NumberFormat("da-DK", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Averages of guest counts: 525.5 → "525,5" (data-model.md, Beregnede værdier) */
export function formatOneDecimal(n: number): string {
  return oneDecimalFormat.format(n);
}

/** A share with three decimals as a percentage: 0.804 → "80,4 %" (no line break before %) */
export function formatShare(share: number): string {
  return `${oneDecimalFormat.format(Math.round(share * 1000) / 10)} %`;
}

const axisFormat = new Intl.NumberFormat("da-DK", { notation: "compact", maximumFractionDigits: 1 });

/** Axis ticks: øre → short kroner, e.g. 2000000 → "20 t." */
export function formatAxisKroner(ore: number): string {
  return axisFormat.format(ore / 100);
}
