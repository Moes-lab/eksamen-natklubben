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

export type NewExpenseCategory = { name: string; group: ExpenseGroup };
export type ExpenseCategoryChanges = Partial<{ name: string; isHidden: boolean }>;

/**
 * A row lock until the transaction ends: "use" when an expense or a fixed cost is about to
 * refer to the category, "change" when the category itself changes, and "delete" when it is
 * deleted. "delete" (FOR UPDATE) makes a new reference wait and then find no category, and
 * it waits for a reference that is being saved, so the category's use is known for sure.
 */
export type CategoryLock = "use" | "change" | "delete";

const LOCK_STRENGTH = { use: "key share", change: "no key update", delete: "update" } as const;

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

  /**
   * With `lock` inside a transaction (see CategoryLock). `inUse` is read in the same
   * statement as the lock: after waiting for "delete", read the category again for its use.
   */
  async findById(id: number, tx?: Tx, lock?: CategoryLock): Promise<ExpenseCategoryData | undefined> {
    const query = exec(tx).select(columns).from(expenseCategories).where(eq(expenseCategories.id, id)).limit(1);
    const [row] = await (lock ? query.for(LOCK_STRENGTH[lock]) : query);
    return row;
  },

  /** The category with the name, regardless of case (names are unique that way). */
  async findByName(name: string, tx?: Tx): Promise<ExpenseCategoryData | undefined> {
    const [row] = await exec(tx)
      .select(columns)
      .from(expenseCategories)
      .where(sql`lower(${expenseCategories.name}) = lower(${name})`)
      .limit(1);
    return row;
  },

  /** Inserts the category (inside the caller's transaction) and returns its id. */
  async create(row: NewExpenseCategory, tx?: Tx): Promise<number> {
    const [inserted] = await exec(tx)
      .insert(expenseCategories)
      .values(row)
      .returning({ id: expenseCategories.id });
    return inserted.id;
  },

  async update(id: number, changes: ExpenseCategoryChanges, tx?: Tx): Promise<void> {
    await exec(tx)
      .update(expenseCategories)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(expenseCategories.id, id));
  },

  async delete(id: number, tx?: Tx): Promise<void> {
    await exec(tx).delete(expenseCategories).where(eq(expenseCategories.id, id));
  },
};
