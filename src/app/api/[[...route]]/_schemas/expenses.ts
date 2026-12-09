import { z } from "@hono/zod-openapi";
import type {
  ExpenseCategoryView,
  ExpenseCreateResultView,
  ExpenseListView,
  ExpenseView,
} from "@/server/services/expense.service";
import { AmountOre, DjOrigin, Id, IdBody, IsoDate, Timestamp, UserRef } from "./common";

// Expenses and expense categories (contracts/openapi.yaml, "Udgifter").

export const ExpenseGroup = z
  .enum(["artist", "staff", "bar", "other", "fixed"])
  .openapi("ExpenseGroup", { description: "Artist, personale, bar, øvrige og faste udgifter." });

export const ExpenseCategoryRef = z
  .object({ id: z.number().int(), name: z.string(), group: ExpenseGroup })
  .openapi("ExpenseCategoryRef");

export const ExpenseCategory = z
  .object({
    id: z.number().int(),
    name: z.string(),
    group: ExpenseGroup,
    isHidden: z.boolean(),
    isSystem: z.boolean(),
    inUse: z.boolean().openapi({ description: "Brugt af en udgift eller fast udgift; kan kun skjules." }),
  })
  .openapi("ExpenseCategory");

export const DjRef = z
  .object({ id: z.number().int(), name: z.string(), origin: DjOrigin.nullable() })
  .openapi("DjRef");

export const Expense = z
  .object({
    id: z.number().int(),
    date: IsoDate,
    category: ExpenseCategoryRef,
    amountOre: AmountOre,
    description: z.string().nullable(),
    dj: DjRef.nullable(),
    allocationGroupId: z.uuid().nullable().openapi({ description: "Fælles for en udgift fordelt på flere aftener." }),
    createdBy: UserRef,
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .openapi("Expense");

export const ExpenseList = z
  .object({ date: IsoDate, items: z.array(Expense), totalOre: AmountOre })
  .openapi("ExpenseList");

const Description = z
  .string({ error: "Beskrivelsen skal være tekst." })
  .max(200, "Beskrivelsen må højst være 200 tegn.")
  .nullable();

export const ExpenseCreate = z
  .strictObject({
    categoryId: IdBody,
    amountOre: AmountOre,
    description: Description.optional(),
    djId: IdBody.nullable().optional(),
    dates: z
      .array(IsoDate)
      .min(1, "Vælg mindst én aften.")
      .max(7, "En udgift kan højst fordeles på 7 aftener.")
      .refine((dates) => new Set(dates).size === dates.length, "Den samme aften er valgt flere gange.")
      .openapi({ description: "Én dato = udgift på én aften. Flere datoer = beløbet fordeles ligeligt." }),
  })
  .openapi("ExpenseCreate");

export const ExpenseCreateResult = z
  .object({ allocationGroupId: z.uuid().nullable(), items: z.array(Expense) })
  .openapi("ExpenseCreateResult");

export const ExpenseUpdate = z
  .strictObject({
    categoryId: IdBody.optional(),
    amountOre: AmountOre.optional(),
    description: Description.optional(),
    djId: IdBody.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Angiv mindst ét felt.")
  .openapi("ExpenseUpdate");

export const ExpenseIdParams = z.object({
  expenseId: Id.openapi({ param: { name: "expenseId", in: "path" } }),
});

export const IncludeHiddenQuery = z.object({
  includeHidden: z
    .preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean())
    .optional()
    .openapi({ param: { name: "includeHidden", in: "query" }, description: "Medtag skjulte kategorier." }),
});

// ---- Mapping to JSON

export function toExpenseJson(e: ExpenseView): z.infer<typeof Expense> {
  return { ...e, createdAt: e.createdAt.toISOString(), updatedAt: e.updatedAt.toISOString() };
}

export function toExpenseListJson(list: ExpenseListView): z.infer<typeof ExpenseList> {
  return { ...list, items: list.items.map(toExpenseJson) };
}

export function toExpenseCreateResultJson(result: ExpenseCreateResultView): z.infer<typeof ExpenseCreateResult> {
  return { ...result, items: result.items.map(toExpenseJson) };
}

export function toExpenseCategoryJson(c: ExpenseCategoryView): z.infer<typeof ExpenseCategory> {
  return { id: c.id, name: c.name, group: c.group, isHidden: c.isHidden, isSystem: c.isSystem, inUse: c.inUse };
}
