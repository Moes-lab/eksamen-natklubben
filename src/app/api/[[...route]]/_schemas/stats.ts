import { z } from "@hono/zod-openapi";
import { BooleanQuery, Id, IsoDate, NullableAmountOre, SpecialCondition, Weekday } from "./common";
import { DjRef } from "./expenses";
import { EventBrief, OrganizerRef } from "./results";

// Key figures for organizers and DJs (US-23, FR-025) and evenings side by side (US-24,
// FR-026, FR-028) – contracts/openapi.yaml, StatsNight, EntityStats and CompareReport.

const AverageGuests = z.number().nullable().openapi({ description: "Én decimal." });

export const StatsNight = z
  .object({
    date: IsoDate,
    events: z.array(EventBrief),
    specialCondition: SpecialCondition.nullable(),
    payingGuests: z.number().int().nullable(),
    entranceOre: NullableAmountOre,
    barOre: NullableAmountOre,
    nightReportExists: z.boolean(),
  })
  .openapi("StatsNight");

const entityStats = {
  nightCount: z.number().int().min(0),
  avgPayingGuests: AverageGuests,
  avgDoorAndBarRevenueOre: NullableAmountOre,
  basedOnSingleNight: z.boolean().openapi({ description: "true, hvis nøgletallene kun bygger på én aften." }),
  nights: z.array(StatsNight),
};

export const OrganizerStats = z.object({ organizer: OrganizerRef, ...entityStats }).openapi("OrganizerStats");
export const DjStats = z.object({ dj: DjRef, ...entityStats }).openapi("DjStats");

export const CompareNight = z
  .object({
    date: IsoDate,
    weekday: z.number().int().min(1).max(7),
    events: z.array(EventBrief),
    specialCondition: SpecialCondition.nullable(),
    payingGuests: z.number().int().nullable(),
    totalGuests: z.number().int().nullable(),
    entranceOre: NullableAmountOre,
    barOre: NullableAmountOre,
    barPerPayingGuestOre: NullableAmountOre,
    barPerGuestOre: NullableAmountOre,
  })
  .openapi("CompareNight");

export const CompareReport = z
  .object({
    from: IsoDate,
    to: IsoDate,
    weekday: z.number().int().min(1).max(7).nullable(),
    organizerId: z.number().int().nullable(),
    excludeSpecial: z.boolean(),
    nights: z.array(CompareNight),
  })
  .openapi("CompareReport");

const excludeSpecial = BooleanQuery.optional().openapi({
  param: { name: "excludeSpecial", in: "query" },
  description: "Udelad aftener med særlige forhold (US-04, US-24, US-25).",
});

export const StatsQuery = z.object({
  from: IsoDate.optional().openapi({ param: { name: "from", in: "query" } }),
  to: IsoDate.optional().openapi({ param: { name: "to", in: "query" } }),
  excludeSpecial,
});

export const CompareQuery = z.object({
  from: IsoDate.openapi({ param: { name: "from", in: "query" } }),
  to: IsoDate.openapi({ param: { name: "to", in: "query" } }),
  weekday: Weekday.optional().openapi({ param: { name: "weekday", in: "query" } }),
  organizerId: Id.optional().openapi({ param: { name: "organizerId", in: "query" } }),
  excludeSpecial,
});
