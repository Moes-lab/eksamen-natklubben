import "server-only";

// Pure functions for an opening day's summary (data-model.md, Beregnede værdier and
// Tilstande). All amounts are integers in øre; null means "mangler" and is never 0.

export const REVENUE_SOURCES = ["entrance", "main_bar", "backyard", "wardrobe"] as const;
export type RevenueSourceKey = (typeof REVENUE_SOURCES)[number];

export type RevenueLike = {
  source: RevenueSourceKey;
  status: "registered" | "closed" | "missing";
  amountOre: number | null;
};

export type GuestCountsLike = {
  paying: number | null;
  guestList: number | null;
  regularPlusOne: number | null;
  companions: number | null;
};

export type CashCountLike = {
  differenceOre: number | null;
  floatStartOre: number | null;
  cashTotalOre: number | null;
};

export type NightReportLike = {
  moodScore: number | null;
  narrative: string | null;
};

/** Amount that counts for a source: registered amount, 0 for closed, null otherwise. */
export function revenueAmount(revenues: readonly RevenueLike[], source: RevenueSourceKey) {
  const row = revenues.find((r) => r.source === source);
  if (!row) return null;
  if (row.status === "closed") return 0;
  if (row.status === "registered") return row.amountOre;
  return null;
}

/**
 * Total revenue: Σ registered amounts, closed = 0 kr. Missing when there are no revenue
 * rows at all. Provisional when a source is not registered or registered as missing.
 */
export function revenueTotal(revenues: readonly RevenueLike[]): {
  totalOre: number | null;
  isProvisional: boolean;
} {
  if (revenues.length === 0) return { totalOre: null, isProvisional: true };

  let totalOre = 0;
  let isProvisional = false;
  for (const source of REVENUE_SOURCES) {
    const amount = revenueAmount(revenues, source);
    if (amount === null) isProvisional = true;
    else totalOre += amount;
  }
  return { totalOre, isProvisional };
}

/** Guests in total. Missing if any of the four categories is missing. */
export function guestTotal(counts: GuestCountsLike | null | undefined): number | null {
  if (!counts) return null;
  const values = [counts.paying, counts.guestList, counts.regularPlusOne, counts.companions];
  if (values.some((v) => v === null)) return null;
  return (values as number[]).reduce((sum, v) => sum + v, 0);
}

export type DayCompletenessInput = {
  revenues: readonly RevenueLike[];
  guestCounts: GuestCountsLike | null | undefined;
  cashCount: CashCountLike | null | undefined;
  nightReport: NightReportLike | null | undefined;
  eventCount: number;
};

/**
 * "Komplet" (the evening can be closed, FR-010): all four revenue sources have a row,
 * all guest categories, all cash count fields, mood and narrative, and at least one event.
 * A revenue registered as missing with a reason does not block closing.
 */
export function isComplete(input: DayCompletenessInput): boolean {
  const allSources = REVENUE_SOURCES.every((s) => input.revenues.some((r) => r.source === s));
  const guests = guestTotal(input.guestCounts) !== null;
  const cash =
    !!input.cashCount &&
    input.cashCount.differenceOre !== null &&
    input.cashCount.floatStartOre !== null &&
    input.cashCount.cashTotalOre !== null;
  const report =
    !!input.nightReport &&
    input.nightReport.moodScore !== null &&
    !!input.nightReport.narrative?.trim();
  return allSources && guests && cash && report && input.eventCount > 0;
}
