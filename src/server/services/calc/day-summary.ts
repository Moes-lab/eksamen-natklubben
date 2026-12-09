import "server-only";
import { formatMonth } from "@/lib/format";
import { GUEST_CATEGORIES } from "@/lib/guest-categories";
import type { MissingItem } from "../errors";

// Pure functions for an opening day's summary (data-model.md, Beregnede værdier and
// Tilstande). All amounts are integers in øre; null means "mangler" and is never 0.

export const REVENUE_SOURCES = ["entrance", "main_bar", "backyard", "wardrobe"] as const;
export type RevenueSourceKey = (typeof REVENUE_SOURCES)[number];

export const SOURCE_LABELS: Record<RevenueSourceKey, string> = {
  entrance: "Entré",
  main_bar: "Indebar",
  backyard: "Udebar",
  wardrobe: "Garderobe",
};

export type RevenueLike = {
  source: RevenueSourceKey;
  status: "registered" | "closed" | "missing";
  amountOre: number | null;
};

/** A revenue row with the reason a source is missing (revenues.missing_reason). */
export type RevenueWithReason = RevenueLike & { missingReason?: string | null };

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

// ---- What is missing (US-17, FR-010, FR-019)

export type DayCompletenessInput = {
  revenues: readonly RevenueWithReason[];
  guestCounts: GuestCountsLike | null | undefined;
  cashCount: CashCountLike | null | undefined;
  nightReport: NightReportLike | null | undefined;
  eventCount: number;
};

/** The costs only the manager sees in "Hvad mangler": staff expense and fixed costs. */
export type CostCompletenessInput = {
  /** The opening day, YYYY-MM-DD */
  date: string;
  hasStaffExpense: boolean;
  /** The month of the date has at least one fixed cost */
  hasFixedCosts: boolean;
};

const CASH_FIELDS = [
  { key: "differenceOre", label: "Kassedifference" },
  { key: "floatStartOre", label: "Byttepenge ved start" },
  { key: "cashTotalOre", label: "Kontant i alt" },
] as const satisfies readonly { key: keyof CashCountLike; label: string }[];

/** "2026-01-03" → "januar 2026" */
export function monthLabel(isoDate: string): string {
  return formatMonth(isoDate.slice(0, 7));
}

/** "Kassen kunne ikke printe" → "kassen kunne ikke printe", for a phrase inside a sentence. */
export function lowerFirst(text: string): string {
  return text.charAt(0).toLocaleLowerCase("da-DK") + text.slice(1);
}

/** ["a"] → "a"; ["a", "b", "c"] → "a, b og c" */
function listOf(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} og ${words[words.length - 1]}`;
}

/**
 * The label of a part with several fields: "ikke registreret" (or `nothing`) when none of the
 * fields is filled in, otherwise the fields that are missing; null when the part is complete.
 */
function partLabel(
  part: string,
  missing: readonly string[],
  fieldCount: number,
  nothing = "ikke registreret",
): string | null {
  if (missing.length === 0) return null;
  if (missing.length === fieldCount) return `${part}: ${nothing}`;
  return `${part}: mangler ${listOf(missing.map(lowerFirst))}`;
}

/**
 * The revenue sources (FR-005): a source without a row blocks closing; a source registered
 * as missing does not (the result is provisional) and shows the reason.
 */
export function revenueMissingItems(revenues: readonly RevenueWithReason[]): MissingItem[] {
  const items: MissingItem[] = [];
  for (const source of REVENUE_SOURCES) {
    const row = revenues.find((r) => r.source === source);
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
  return items;
}

/**
 * Guest counts, cash count, event and night report (FR-008–FR-010). Every item blocks
 * closing. 0 and a negative cash difference count as filled in; a blank narrative does not.
 */
export function registrationMissingItems(
  input: Pick<DayCompletenessInput, "guestCounts" | "cashCount" | "nightReport" | "eventCount">,
): MissingItem[] {
  const items: MissingItem[] = [];

  const guests = GUEST_CATEGORIES.filter((c) => input.guestCounts?.[c.key] == null).map((c) => c.label);
  const guestLabel = partLabel("Gæstetal", guests, GUEST_CATEGORIES.length);
  if (guestLabel) items.push({ code: "guest_counts_incomplete", label: guestLabel, blocksClosing: true });

  const cash = CASH_FIELDS.filter((f) => input.cashCount?.[f.key] == null).map((f) => f.label);
  const cashLabel = partLabel("Kasseopgørelse", cash, CASH_FIELDS.length);
  if (cashLabel) items.push({ code: "cash_count_incomplete", label: cashLabel, blocksClosing: true });

  if (input.eventCount === 0) items.push({ code: "no_event", label: "Event: ikke tilføjet", blocksClosing: true });

  const report = [
    ...(input.nightReport?.moodScore == null ? ["Stemning"] : []),
    ...(input.nightReport?.narrative?.trim() ? [] : ["Aftenens forløb"]),
  ];
  const reportLabel = partLabel("Night report", report, 2, "ikke udfyldt");
  if (reportLabel) items.push({ code: "night_report_incomplete", label: reportLabel, blocksClosing: true });

  return items;
}

/**
 * The manager's items (FR-019): the staff expense and the month's fixed costs. They make the
 * result provisional or leave the full result missing, but never block closing.
 */
export function costMissingItems(costs: CostCompletenessInput): MissingItem[] {
  const items: MissingItem[] = [];
  if (!costs.hasStaffExpense) {
    items.push({ code: "no_staff_expense", label: "Personaleudgift: ikke registreret", blocksClosing: false });
  }
  if (!costs.hasFixedCosts) {
    items.push({
      code: "fixed_costs_not_registered",
      label: `Faste udgifter for ${monthLabel(costs.date)}: ikke registreret`,
      blocksClosing: false,
    });
  }
  return items;
}

/**
 * "Hvad mangler" (US-17): revenue sources, guest counts, cash count, event and night report,
 * then – when given, for the manager – the costs. Always in this order.
 */
export function completenessItems(input: DayCompletenessInput, costs?: CostCompletenessInput): MissingItem[] {
  return [
    ...revenueMissingItems(input.revenues),
    ...registrationMissingItems(input),
    ...(costs ? costMissingItems(costs) : []),
  ];
}

/**
 * "Komplet" (the evening can be closed, FR-010): nothing that blocks closing is missing. A
 * revenue registered as missing with a reason does not block closing.
 */
export function isComplete(input: DayCompletenessInput): boolean {
  return completenessItems(input).every((item) => !item.blocksClosing);
}
