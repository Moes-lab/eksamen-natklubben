import { z } from "@hono/zod-openapi";
import type { HistoryPage } from "@/server/services/history.service";
import { IsoDate, Timestamp, UserRef, YearMonth } from "./common";

// An evening's history (contracts/openapi.yaml: HistoryEntry, HistoryList). Each entry has the
// raw values and the same entry in words, formatted the Danish way (US-06, FR-031).

export const HistoryEntry = z
  .object({
    id: z.number().int(),
    occurredAt: Timestamp,
    user: UserRef.nullable().openapi({ description: "null = systemet." }),
    action: z.enum(["create", "update", "delete", "close"]),
    entityType: z.string().openapi({ examples: ["revenue"] }),
    entityId: z.string(),
    openingDayDate: IsoDate.nullable().openapi({ description: "Aftenen, posten hører til. null for faste udgifter." }),
    affectsMonth: YearMonth.nullable().openapi({
      description: "Måneden, hvis ændringen påvirker andelen af faste udgifter (FR-037).",
    }),
    field: z.string().nullable().openapi({ examples: ["amountOre"] }),
    oldValue: z.unknown().openapi({ description: "Gammel værdi (JSON). null ved oprettelse." }),
    newValue: z.unknown().openapi({ description: "Ny værdi (JSON). null ved sletning." }),
    subject: z.string().openapi({ examples: ["Garderobe"] }),
    fieldLabel: z.string().nullable().openapi({ examples: ["Beløb"] }),
    oldText: z.string().nullable().openapi({ examples: ["5.940,00 kr."] }),
    newText: z.string().nullable().openapi({ examples: ["6.000,00 kr."] }),
  })
  .openapi("HistoryEntry");

export const HistoryList = z
  .object({
    items: z.array(HistoryEntry),
    total: z.number().int().min(0),
    limit: z.number().int(),
    offset: z.number().int(),
  })
  .openapi("HistoryList");

export const HistoryQuery = z.object({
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

export function toHistoryListJson(page: HistoryPage): z.infer<typeof HistoryList> {
  return {
    items: page.items.map((entry) => ({ ...entry, occurredAt: entry.occurredAt.toISOString() })),
    total: page.total,
    limit: page.limit,
    offset: page.offset,
  };
}
