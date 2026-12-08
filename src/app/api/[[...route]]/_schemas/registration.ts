import { z } from "@hono/zod-openapi";
import type {
  CashCountView,
  GuestCountsView,
  NightReportView,
  RevenueListView,
  RevenueView,
} from "@/server/services/registration.service";
import { AmountOre, IsoDate, NullableAmountOre, Timestamp, UserRef } from "./common";

// Registration: revenues, guest counts, cash count and night report (contracts/openapi.yaml,
// "Registrering").

export const RevenueSource = z
  .enum(["entrance", "main_bar", "backyard", "wardrobe"])
  .openapi("RevenueSource", {
    description: "Entré, indebar (Main bar), udebar (Backyard) og garderobe (Wardrobe).",
  });
export const RevenueStatus = z
  .enum(["not_registered", "registered", "closed", "missing"])
  .openapi("RevenueStatus", {
    description:
      "closed = kilden var lukket (0 kr.). missing = kunne ikke aflæses (med begrundelse).",
  });

export const RevenuePathParams = z.object({
  date: IsoDate.openapi({ param: { name: "date", in: "path" } }),
  source: RevenueSource.openapi({ param: { name: "source", in: "path" } }),
});

const nullableUser = UserRef.nullable();
const nullableTimestamp = Timestamp.nullable();

// ---- Revenues

export const Revenue = z
  .object({
    source: RevenueSource,
    status: RevenueStatus,
    amountOre: NullableAmountOre,
    missingReason: z.string().nullable(),
    updatedBy: nullableUser,
    updatedAt: nullableTimestamp,
  })
  .openapi("Revenue");

export const RevenueList = z
  .object({
    date: IsoDate,
    items: z.array(Revenue).length(4),
    totalOre: NullableAmountOre,
    isProvisional: z.boolean(),
  })
  .openapi("RevenueList");

const RevenueRegisteredInput = z
  .strictObject({ status: z.literal("registered"), amountOre: AmountOre })
  .openapi("RevenueRegisteredInput");
const RevenueClosedInput = z
  .strictObject({ status: z.literal("closed") })
  .openapi("RevenueClosedInput");
const RevenueMissingInput = z
  .strictObject({
    status: z.literal("missing"),
    missingReason: z
      .string({ error: "Begrundelsen skal udfyldes." })
      .trim()
      .min(1, "Begrundelsen skal udfyldes.")
      .max(200, "Begrundelsen må højst være 200 tegn.")
      .openapi({ examples: ["Kassen kunne ikke printe"] }),
  })
  .openapi("RevenueMissingInput");

export const RevenueInput = z
  .discriminatedUnion("status", [RevenueRegisteredInput, RevenueClosedInput, RevenueMissingInput])
  .openapi("RevenueInput");

// ---- Guest counts

const Count = z
  .number({ error: "Antallet skal være et tal." })
  .int("Antallet skal være et helt tal.")
  .min(0, "Antallet skal være mindst 0.")
  .max(1_000_000, "Antallet er for stort.")
  .nullable();

export const GuestCounts = z
  .object({
    paying: Count,
    guestList: Count,
    regularPlusOne: Count.openapi({ description: "Bakkemønt." }),
    companions: Count,
    totalGuests: z.number().int().nullable().openapi({ description: "null, hvis en kategori mangler." }),
    updatedBy: nullableUser,
    updatedAt: nullableTimestamp,
  })
  .openapi("GuestCounts");

export const GuestCountsInput = z
  .strictObject({
    paying: Count.optional(),
    guestList: Count.optional(),
    regularPlusOne: Count.optional(),
    companions: Count.optional(),
  })
  .openapi("GuestCountsInput");

// ---- Cash count

const NonNegativeOre = AmountOre.nullable();

export const CashCount = z
  .object({
    differenceOre: z.number().int().nullable().openapi({ description: "Må være negativ." }),
    floatStartOre: NullableAmountOre,
    cashTotalOre: NullableAmountOre,
    updatedBy: nullableUser,
    updatedAt: nullableTimestamp,
  })
  .openapi("CashCount");

export const CashCountInput = z
  .strictObject({
    // The difference may be negative (FR-036); all other amounts may not.
    differenceOre: z
      .number({ error: "Beløbet skal være et tal." })
      .int("Beløbet skal være et helt antal øre.")
      .min(-Number.MAX_SAFE_INTEGER)
      .max(Number.MAX_SAFE_INTEGER)
      .nullable()
      .optional()
      .openapi({ examples: [-7000] }),
    floatStartOre: NonNegativeOre.optional(),
    cashTotalOre: NonNegativeOre.optional(),
  })
  .openapi("CashCountInput");

// ---- Night report

const Text = (max: number) =>
  z
    .string({ error: "Teksten skal være tekst." })
    .max(max, `Teksten må højst være ${max} tegn.`)
    .nullable();

export const NightReport = z
  .object({
    exists: z.boolean(),
    moodScore: z.number().int().min(1).max(5).nullable(),
    moodComment: z.string().nullable(),
    narrative: z.string().nullable().openapi({ description: "Aftenens forløb." }),
    problems: z.string().nullable(),
    damages: z.string().nullable(),
    followUpNotes: z.string().nullable(),
    updatedBy: nullableUser,
    updatedAt: nullableTimestamp,
  })
  .openapi("NightReport");

export const NightReportInput = z
  .strictObject({
    moodScore: z
      .number({ error: "Stemningen skal være et tal fra 1 til 5." })
      .int("Stemningen skal være et helt tal fra 1 til 5.")
      .min(1, "Stemningen skal være fra 1 til 5.")
      .max(5, "Stemningen skal være fra 1 til 5.")
      .nullable()
      .optional(),
    moodComment: Text(500).optional(),
    narrative: Text(5000).optional(),
    problems: Text(5000).optional(),
    damages: Text(5000).optional(),
    followUpNotes: Text(5000).optional(),
  })
  .openapi("NightReportInput");

// ---- Mapping to JSON

type WithAudit = { updatedAt: Date | null };
const stamp = (v: WithAudit) => (v.updatedAt ? v.updatedAt.toISOString() : null);

export function toRevenueJson(r: RevenueView): z.infer<typeof Revenue> {
  return { ...r, updatedAt: stamp(r) };
}

export function toRevenueListJson(list: RevenueListView): z.infer<typeof RevenueList> {
  return { ...list, items: list.items.map(toRevenueJson) };
}

export function toGuestCountsJson(g: GuestCountsView): z.infer<typeof GuestCounts> {
  return { ...g, updatedAt: stamp(g) };
}

export function toCashCountJson(c: CashCountView): z.infer<typeof CashCount> {
  return { ...c, updatedAt: stamp(c) };
}

export function toNightReportJson(n: NightReportView): z.infer<typeof NightReport> {
  return { ...n, updatedAt: stamp(n) };
}
