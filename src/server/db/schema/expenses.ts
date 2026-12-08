import "server-only";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { ore, timestamps } from "./columns";
import { expenseGroup } from "./enums";
import { djs, openingDays } from "./opening-days";

// data-model.md: expense_categories. A used category can only be hidden (FR-014).
export const expenseCategories = pgTable(
  "expense_categories",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: text("name").notNull(),
    group: expenseGroup("group").notNull(),
    isHidden: boolean("is_hidden").notNull().default(false),
    isSystem: boolean("is_system").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("expense_categories_name_lower_idx").on(sql`lower(${t.name})`),
    check("expense_categories_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 60`),
  ],
);

// data-model.md: expenses. The category's group must not be `fixed` (checked in the service).
export const expenses = pgTable(
  "expenses",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    openingDayId: integer("opening_day_id")
      .notNull()
      .references(() => openingDays.id, { onDelete: "restrict" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => expenseCategories.id, { onDelete: "restrict" }),
    amountOre: ore("amount_ore").notNull(),
    description: text("description"),
    djId: integer("dj_id").references(() => djs.id),
    // Same value for an expense split over several evenings (Å-08)
    allocationGroupId: uuid("allocation_group_id"),
    createdBy: integer("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    index("expenses_opening_day_id_idx").on(t.openingDayId),
    index("expenses_category_id_idx").on(t.categoryId),
    check("expenses_amount", sql`${t.amountOre} >= 0`),
    check(
      "expenses_description_length",
      sql`${t.description} IS NULL OR char_length(${t.description}) <= 200`,
    ),
  ],
);

// data-model.md: fixed_costs. One per category per month (FR-037).
export const fixedCosts = pgTable(
  "fixed_costs",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    month: date("month", { mode: "string" }).notNull(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => expenseCategories.id, { onDelete: "restrict" }),
    amountOre: ore("amount_ore").notNull(),
    note: text("note"),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    unique("fixed_costs_month_category_key").on(t.month, t.categoryId),
    check("fixed_costs_first_of_month", sql`EXTRACT(DAY FROM ${t.month}) = 1`),
    check("fixed_costs_amount", sql`${t.amountOre} >= 0`),
    check("fixed_costs_note_length", sql`${t.note} IS NULL OR char_length(${t.note}) <= 200`),
  ],
);

export type ExpenseCategoryRow = typeof expenseCategories.$inferSelect;
export type ExpenseRow = typeof expenses.$inferSelect;
export type FixedCostRow = typeof fixedCosts.$inferSelect;
