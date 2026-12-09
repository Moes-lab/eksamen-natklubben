import { z } from "@hono/zod-openapi";
import type { FixedCostMonthView, FixedCostView } from "@/server/services/fixed-cost.service";
import { AmountOre, Id, IdBody, Timestamp, UserRef, YearMonth } from "./common";
import { ExpenseCategoryRef } from "./expenses";

// Fixed costs per month (contracts/openapi.yaml, "Faste udgifter").

const Note = z
  .string({ error: "Noten skal være tekst." })
  .max(200, "Noten må højst være 200 tegn.")
  .nullable();

export const FixedCost = z
  .object({
    id: z.number().int(),
    month: YearMonth,
    category: ExpenseCategoryRef,
    amountOre: AmountOre,
    note: z.string().nullable(),
    updatedBy: UserRef,
    updatedAt: Timestamp,
  })
  .openapi("FixedCost");

export const FixedCostMonth = z
  .object({
    month: YearMonth,
    items: z.array(FixedCost),
    totalOre: AmountOre,
    openingDayCount: z.number().int().min(0),
    sharePerDayOre: z
      .number()
      .int()
      .nullable()
      .openapi({
        description:
          "Grundandel pr. åbningsdag (totalOre / openingDayCount rundet ned). De første totalOre mod openingDayCount dage får 1 øre ekstra. null, hvis der ingen åbningsdage er.",
      }),
  })
  .openapi("FixedCostMonth");

export const FixedCostCreate = z
  .strictObject({
    month: YearMonth,
    categoryId: IdBody,
    amountOre: AmountOre,
    note: Note.optional(),
  })
  .openapi("FixedCostCreate");

export const FixedCostUpdate = z
  .strictObject({ amountOre: AmountOre.optional(), note: Note.optional() })
  .refine((v) => Object.keys(v).length > 0, "Angiv mindst ét felt.")
  .openapi("FixedCostUpdate");

export const FixedCostIdParams = z.object({
  fixedCostId: Id.openapi({ param: { name: "fixedCostId", in: "path" } }),
});

export const MonthQuery = z.object({
  month: YearMonth.openapi({ param: { name: "month", in: "query" } }),
});

// ---- Mapping to JSON

export function toFixedCostJson(f: FixedCostView): z.infer<typeof FixedCost> {
  return {
    id: f.id,
    month: f.month,
    category: f.category,
    amountOre: f.amountOre,
    note: f.note,
    updatedBy: f.updatedBy,
    updatedAt: f.updatedAt.toISOString(),
  };
}

export function toFixedCostMonthJson(m: FixedCostMonthView): z.infer<typeof FixedCostMonth> {
  return { ...m, items: m.items.map(toFixedCostJson) };
}
