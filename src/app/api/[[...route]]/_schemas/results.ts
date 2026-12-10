import { z } from "@hono/zod-openapi";
import type { DayResult } from "@/server/services/calc/result";
import type { PeriodReportView } from "@/server/services/result.service";
import {
  AmountOre,
  EventType,
  Id,
  IsoDate,
  MissingItem,
  NullableAmountOre,
  OpeningDayStatus,
  SpecialCondition,
  Weekday,
} from "./common";
import { ExpenseCategoryRef } from "./expenses";
import { RevenueSource, RevenueStatus } from "./registration";

// Results and reports (contracts/openapi.yaml, "Resultater og rapporter").

/** An amount in øre that may be negative, e.g. a result. */
const SignedOre = z.number().int();

export const GoalMetric = z.enum(["paying_guests", "contribution", "full_result"]).openapi("GoalMetric");

export const OrganizerRef = z.object({ id: z.number().int(), name: z.string() }).openapi("OrganizerRef");

export const EventBrief = z
  .object({ id: z.number().int(), name: z.string(), type: EventType, organizer: OrganizerRef.nullable() })
  .openapi("EventBrief");

export const RevenueLine = z
  .object({ source: RevenueSource, status: RevenueStatus, amountOre: NullableAmountOre })
  .openapi("RevenueLine");

export const CategoryAmount = z
  .object({ category: ExpenseCategoryRef, amountOre: AmountOre })
  .openapi("CategoryAmount");

export const BarFigures = z
  .object({
    mainBarOre: NullableAmountOre,
    backyardOre: NullableAmountOre,
    barSalesOre: NullableAmountOre,
    perPayingGuestOre: NullableAmountOre,
    perGuestOre: NullableAmountOre,
    barExpensesOre: NullableAmountOre,
    barResultOre: SignedOre.nullable().openapi({
      description: "Barsalg minus udgifter i gruppen bar. null, hvis der ingen barudgifter er (FR-034).",
    }),
  })
  .openapi("BarFigures");

export const GoalStatus = z
  .object({ metric: GoalMetric, target: z.number().int().min(0), actual: SignedOre.nullable(), isBelow: z.boolean() })
  .openapi("GoalStatus");

export const ResultBreakdown = z
  .object({
    date: IsoDate,
    weekday: Weekday,
    status: OpeningDayStatus,
    isProvisional: z.boolean(),
    missing: z.array(MissingItem),
    revenues: z.array(RevenueLine),
    revenueTotalOre: NullableAmountOre,
    expensesByCategory: z.array(CategoryAmount),
    nightExpensesTotalOre: AmountOre,
    contributionOre: SignedOre.nullable().openapi({ description: "Dækningsbidrag. Kan være negativt." }),
    fixedCostShareOre: NullableAmountOre,
    fullResultOre: SignedOre.nullable().openapi({ description: "Fuldt resultat. Kan være negativt." }),
    isLoss: z.boolean(),
    payingGuests: z.number().int().nullable(),
    totalGuests: z.number().int().nullable(),
    bar: BarFigures,
    goals: z.array(GoalStatus),
  })
  .openapi("ResultBreakdown");

export const PeriodDay = z
  .object({
    date: IsoDate,
    weekday: Weekday,
    events: z.array(EventBrief),
    nightReport: z.object({
      updatedAt: z.iso.datetime(),
      moodScore: z.number().int().min(1).max(5).nullable(),
      narrativePreview: z.string().max(120).nullable(),
    }).nullable(),
    specialCondition: SpecialCondition.nullable(),
    isProvisional: z.boolean(),
    entranceOre: NullableAmountOre,
    barOre: NullableAmountOre,
    wardrobeOre: NullableAmountOre,
    revenueTotalOre: NullableAmountOre,
    nightExpensesOre: AmountOre,
    fixedCostShareOre: NullableAmountOre,
    contributionOre: SignedOre.nullable(),
    fullResultOre: SignedOre.nullable(),
    isLoss: z.boolean(),
    payingGuests: z.number().int().nullable(),
    totalGuests: z.number().int().nullable(),
    barPerPayingGuestOre: NullableAmountOre,
    barPerGuestOre: NullableAmountOre,
    belowGoal: z.array(GoalMetric),
  })
  .openapi("PeriodDay");

export const PeriodTotals = z
  .object({
    openingDayCount: z.number().int().min(0),
    provisionalDayCount: z.number().int().min(0),
    lossDayCount: z.number().int().min(0),
    entranceOre: AmountOre,
    barOre: AmountOre,
    wardrobeOre: AmountOre,
    revenueTotalOre: AmountOre,
    nightExpensesOre: AmountOre,
    fixedCostShareOre: AmountOre,
    contributionOre: SignedOre,
    fullResultOre: SignedOre.nullable().openapi({ description: "null, hvis en dag mangler faste udgifter." }),
    payingGuests: z.number().int().min(0),
    totalGuests: z.number().int().min(0),
    barPerPayingGuestOre: NullableAmountOre,
    barPerGuestOre: NullableAmountOre,
  })
  .openapi("PeriodTotals", {
    description:
      "Summer over alle åbningsdage i perioden med de tilgængelige værdier. contributionOre = revenueTotalOre − nightExpensesOre, og fullResultOre = contributionOre − fixedCostShareOre (data-model, Periodens totaler).",
  });

export const PeriodReport = z
  .object({ from: IsoDate, to: IsoDate, days: z.array(PeriodDay), totals: PeriodTotals })
  .openapi("PeriodReport");

const BooleanQuery = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());

export const PeriodReportQuery = z.object({
  from: IsoDate.openapi({ param: { name: "from", in: "query" } }),
  to: IsoDate.openapi({ param: { name: "to", in: "query" } }),
  eventType: EventType.optional().openapi({ param: { name: "eventType", in: "query" } }),
  organizerId: Id.optional().openapi({ param: { name: "organizerId", in: "query" } }),
  q: z
    .string()
    .trim()
    .min(1, "Skriv mindst ét tegn.")
    .max(120, "Søgningen må højst være 120 tegn.")
    .optional()
    .openapi({
      param: { name: "q", in: "query" },
      description: "Søg i eventnavn (del af navnet, uden forskel på store og små bogstaver).",
    }),
  excludeSpecial: BooleanQuery.optional().openapi({
    param: { name: "excludeSpecial", in: "query" },
    description: "Udelad aftener med særlige forhold (US-04, US-24, US-25).",
  }),
});

// ---- Mapping to JSON

export function toResultJson(r: DayResult): z.infer<typeof ResultBreakdown> {
  return {
    date: r.date,
    weekday: r.weekday,
    status: r.status,
    isProvisional: r.isProvisional,
    missing: r.missing,
    revenues: r.revenues,
    revenueTotalOre: r.revenueTotalOre,
    expensesByCategory: r.expensesByCategory,
    nightExpensesTotalOre: r.nightExpensesTotalOre,
    contributionOre: r.contributionOre,
    fixedCostShareOre: r.fixedCostShareOre,
    fullResultOre: r.fullResultOre,
    isLoss: r.isLoss,
    payingGuests: r.payingGuests,
    totalGuests: r.totalGuests,
    bar: r.bar,
    goals: r.goals,
  };
}

export function toPeriodReportJson(report: PeriodReportView): z.infer<typeof PeriodReport> {
  return { from: report.from, to: report.to, days: report.days, totals: report.totals };
}
