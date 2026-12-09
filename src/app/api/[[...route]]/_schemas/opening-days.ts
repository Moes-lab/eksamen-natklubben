import { z } from "@hono/zod-openapi";
import type { EventData, OpeningDayView, OpeningDaySummary as SummaryData } from "@/server/services/opening-day.service";
import {
  BooleanQuery,
  DjOrigin,
  EventType,
  Id,
  IdBody,
  IsoDate,
  NullableAmountOre,
  OpeningDayStatus,
  SpecialCondition,
  UserRef,
  Weekday,
} from "./common";

const AgeLimit = z.number().int().min(16, "Aldersgrænsen skal være 16–30.").max(30, "Aldersgrænsen skal være 16–30.");
const SpecialConditionNote = z.string().max(200, "Noten må højst være 200 tegn.").nullable();

// ---- Events

export const Event = z
  .object({
    id: z.number().int(),
    name: z.string(),
    type: EventType,
    genre: z.string().nullable(),
    organizer: z.object({ id: z.number().int(), name: z.string() }).nullable(),
    djs: z.array(z.object({ id: z.number().int(), name: z.string(), origin: DjOrigin.nullable() })),
    position: z.number().int().min(0),
  })
  .openapi("Event");

const eventFields = {
  name: z.string().trim().min(1, "Navnet skal udfyldes.").max(120, "Navnet må højst være 120 tegn."),
  type: EventType.optional(),
  genre: z.string().max(60, "Genren må højst være 60 tegn.").nullable().optional(),
  organizerId: IdBody.nullable().optional(),
  djIds: z
    .array(IdBody)
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length, "Den samme DJ står flere gange.")
    .optional(),
  position: z.number().int().min(0).max(20).optional(),
};

export const EventInput = z.strictObject(eventFields).openapi("EventInput");

export const EventUpdate = z
  .strictObject({ ...eventFields, name: eventFields.name.optional() })
  .refine((v) => Object.keys(v).length > 0, "Angiv mindst ét felt.")
  .openapi("EventUpdate");

export const EventIdParams = z.object({
  eventId: Id.openapi({ param: { name: "eventId", in: "path" } }),
});

// ---- Opening days

export const OpeningDaySummary = z
  .object({
    date: IsoDate,
    weekday: z.number().int().min(1).max(7),
    status: OpeningDayStatus,
    ageLimit: z.number().int(),
    entrancePriceOre: NullableAmountOre,
    specialCondition: SpecialCondition.nullable(),
    specialConditionNote: z.string().nullable(),
    events: z.array(Event),
    payingGuests: z.number().int().nullable(),
    totalGuests: z.number().int().nullable(),
    revenueTotalOre: NullableAmountOre,
    isProvisional: z.boolean(),
    nightReportExists: z.boolean(),
    isComplete: z.boolean(),
  })
  .openapi("OpeningDaySummary");

export const OpeningDay = OpeningDaySummary.extend({
  createdBy: UserRef,
  createdAt: z.string(),
  closedBy: UserRef.nullable(),
  closedAt: z.string().nullable(),
}).openapi("OpeningDay");

export const OpeningDayList = z
  .object({
    items: z.array(OpeningDaySummary),
    total: z.number().int().min(0),
    limit: z.number().int(),
    offset: z.number().int(),
  })
  .openapi("OpeningDayList");

export const OpeningDayCreate = z
  .strictObject({
    date: IsoDate,
    ageLimit: AgeLimit.optional(),
    entrancePriceOre: NullableAmountOre.optional(),
    specialCondition: SpecialCondition.nullable().optional(),
    specialConditionNote: SpecialConditionNote.optional(),
    events: z.array(EventInput).max(5).optional(),
  })
  .openapi("OpeningDayCreate");

export const OpeningDayUpdate = z
  .strictObject({
    ageLimit: AgeLimit.optional(),
    entrancePriceOre: NullableAmountOre.optional(),
    specialCondition: SpecialCondition.nullable().optional(),
    specialConditionNote: SpecialConditionNote.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Angiv mindst ét felt.")
  .openapi("OpeningDayUpdate");

// All the search parameters from the contract (US-21, FR-023, FR-028).
export const OpeningDaySearchQuery = z.object({
  from: IsoDate.optional().openapi({ param: { name: "from", in: "query" } }),
  to: IsoDate.optional().openapi({ param: { name: "to", in: "query" } }),
  organizerId: Id.optional().openapi({ param: { name: "organizerId", in: "query" } }),
  djId: Id.optional().openapi({ param: { name: "djId", in: "query" } }),
  eventType: EventType.optional().openapi({ param: { name: "eventType", in: "query" } }),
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
  weekday: Weekday.optional().openapi({ param: { name: "weekday", in: "query" } }),
  status: OpeningDayStatus.optional().openapi({ param: { name: "status", in: "query" } }),
  excludeSpecial: BooleanQuery.optional().openapi({
    param: { name: "excludeSpecial", in: "query" },
    description: "Udelad aftener med særlige forhold (US-04, US-24, US-25).",
  }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(200)
    .default(50)
    .openapi({ param: { name: "limit", in: "query" } }),
  offset: z.coerce
    .number()
    .int()
    .min(0)
    .default(0)
    .openapi({ param: { name: "offset", in: "query" } }),
});

// ---- Mapping to JSON

export function toEventJson(e: EventData): z.infer<typeof Event> {
  return {
    id: e.id,
    name: e.name,
    type: e.type,
    genre: e.genre,
    organizer: e.organizer,
    djs: e.djs,
    position: e.position,
  };
}

export function toSummaryJson(d: SummaryData): z.infer<typeof OpeningDaySummary> {
  return { ...d, events: d.events.map(toEventJson) };
}

export function toOpeningDayJson(d: OpeningDayView): z.infer<typeof OpeningDay> {
  return {
    ...toSummaryJson(d),
    createdBy: d.createdBy,
    createdAt: d.createdAt.toISOString(),
    closedBy: d.closedBy,
    closedAt: d.closedAt ? d.closedAt.toISOString() : null,
  };
}
