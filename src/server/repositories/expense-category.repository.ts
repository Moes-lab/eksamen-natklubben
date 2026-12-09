import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { expenseCategories } from "@/server/db/schema";
import type { ExpenseGroup } from "@/server/db/schema/enums";
import { exec, type Tx } from "./tx";

// Expense categories (data-model.md: expense_categories). A category is "in use" when an
// expense or a fixed cost points to it; then it can only be hidden (FR-014).

export type ExpenseCategoryData = {
  id: number;
  name: string;
  group: ExpenseGroup;
  isHidden: boolean;
  isSystem: boolean;
  inUse: boolean;
};

// Written with explicit aliases: in a single-table select Drizzle leaves column names
// unqualified, so "id" inside the subquery would bind to the subquery's own table.
const inUse = sql<boolean>`(
  EXISTS (SELECT 1 FROM "expenses" e WHERE e."category_id" = "expense_categories"."id")
  OR EXISTS (SELECT 1 FROM "fixed_costs" f WHERE f."category_id" = "expense_categories"."id")
)`;

const columns = {
  id: expenseCategories.id,
  name: expenseCategories.name,
  group: expenseCategories.group,
  isHidden: expenseCategories.isHidden,
  isSystem: expenseCategories.isSystem,
  inUse,
};

export const expenseCategoryRepository = {
  /**
   * Sorted by group (enum order: artist, staff, bar, other, fixed) and name. Hidden
   * categories only with `includeHidden`; `groups` limits the groups.
   */
  async list(
    filter: { includeHidden?: boolean; groups?: readonly ExpenseGroup[] } = {},
    tx?: Tx,
  ): Promise<ExpenseCategoryData[]> {
    return exec(tx)
      .select(columns)
      .from(expenseCategories)
      .where(
        and(
          filter.includeHidden ? undefined : eq(expenseCategories.isHidden, false),
          filter.groups ? inArray(expenseCategories.group, [...filter.groups]) : undefined,
        ),
      )
      .orderBy(asc(expenseCategories.group), asc(sql`lower(${expenseCategories.name})`));
  },

  async findById(id: number, tx?: Tx): Promise<ExpenseCategoryData | undefined> {
    const [row] = await exec(tx)
      .select(columns)
      .from(expenseCategories)
      .where(eq(expenseCategories.id, id))
      .limit(1);
    return row;
  },
};
