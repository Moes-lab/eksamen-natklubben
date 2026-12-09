import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { djs, expenseCategories, expenses, openingDays, users } from "@/server/db/schema";
import type { DjOrigin, ExpenseGroup } from "@/server/db/schema/enums";
import type { UserRefData } from "./revenue.repository";
import { exec, type Tx } from "./tx";

// Expenses for an evening (data-model.md: expenses). The only place with SQL for them.

export type { ExpenseGroup };

export type ExpenseData = {
  id: number;
  openingDayId: number;
  date: string;
  category: { id: number; name: string; group: ExpenseGroup };
  amountOre: number;
  description: string | null;
  dj: { id: number; name: string; origin: DjOrigin | null } | null;
  allocationGroupId: string | null;
  createdBy: UserRefData;
  createdAt: Date;
  updatedAt: Date;
};

/** One row to insert (data-model.md: expenses.*). */
export type NewExpense = {
  openingDayId: number;
  categoryId: number;
  amountOre: number;
  description: string | null;
  djId: number | null;
  allocationGroupId: string | null;
  createdBy: number;
};

export type ExpenseChanges = Partial<Pick<NewExpense, "categoryId" | "amountOre" | "description" | "djId">>;

const columns = {
  id: expenses.id,
  openingDayId: expenses.openingDayId,
  date: openingDays.date,
  categoryId: expenseCategories.id,
  categoryName: expenseCategories.name,
  categoryGroup: expenseCategories.group,
  amountOre: expenses.amountOre,
  description: expenses.description,
  djId: djs.id,
  djName: djs.name,
  djOrigin: djs.origin,
  allocationGroupId: expenses.allocationGroupId,
  createdById: users.id,
  createdByUsername: users.username,
  createdByDisplayName: users.displayName,
  createdAt: expenses.createdAt,
  updatedAt: expenses.updatedAt,
};

type Row = {
  id: number;
  openingDayId: number;
  date: string;
  categoryId: number;
  categoryName: string;
  categoryGroup: ExpenseGroup;
  amountOre: number;
  description: string | null;
  djId: number | null;
  djName: string | null;
  djOrigin: DjOrigin | null;
  allocationGroupId: string | null;
  createdById: number;
  createdByUsername: string;
  createdByDisplayName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function toData(r: Row): ExpenseData {
  return {
    id: r.id,
    openingDayId: r.openingDayId,
    date: r.date,
    category: { id: r.categoryId, name: r.categoryName, group: r.categoryGroup },
    amountOre: r.amountOre,
    description: r.description,
    dj: r.djId === null ? null : { id: r.djId, name: r.djName ?? "", origin: r.djOrigin },
    allocationGroupId: r.allocationGroupId,
    createdBy: { id: r.createdById, username: r.createdByUsername, displayName: r.createdByDisplayName },
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function select(tx?: Tx) {
  return exec(tx)
    .select(columns)
    .from(expenses)
    .innerJoin(openingDays, eq(openingDays.id, expenses.openingDayId))
    .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
    .leftJoin(djs, eq(djs.id, expenses.djId))
    .innerJoin(users, eq(users.id, expenses.createdBy));
}

export const expenseRepository = {
  /** The day's expenses sorted by category group, category name and id. `groups` filters. */
  async listForDay(
    openingDayId: number,
    filter: { groups?: readonly ExpenseGroup[] } = {},
    tx?: Tx,
  ): Promise<ExpenseData[]> {
    const rows = await select(tx)
      .where(
        and(
          eq(expenses.openingDayId, openingDayId),
          filter.groups ? inArray(expenseCategories.group, [...filter.groups]) : undefined,
        ),
      )
      .orderBy(asc(expenseCategories.group), asc(sql`lower(${expenseCategories.name})`), asc(expenses.id));
    return (rows as Row[]).map(toData);
  },

  async findById(id: number, tx?: Tx): Promise<ExpenseData | undefined> {
    const [row] = await select(tx).where(eq(expenses.id, id)).limit(1);
    return row ? toData(row as Row) : undefined;
  },

  /**
   * Σ expenses in the category group per day, for the days with these ids (e.g. the staff
   * expense behind the staffing report). Days without such expenses are not in the map.
   */
  async totalsByDay(
    openingDayIds: readonly number[],
    group: ExpenseGroup,
    tx?: Tx,
  ): Promise<Map<number, number>> {
    if (openingDayIds.length === 0) return new Map();
    const rows = await exec(tx)
      .select({
        openingDayId: expenses.openingDayId,
        totalOre: sql<number>`sum(${expenses.amountOre})`.mapWith(Number),
      })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
      .where(and(inArray(expenses.openingDayId, [...openingDayIds]), eq(expenseCategories.group, group)))
      .groupBy(expenses.openingDayId);
    return new Map(rows.map((r) => [r.openingDayId, r.totalOre]));
  },

  /** The expenses with these ids, sorted by date and id. */
  async findByIds(ids: readonly number[], tx?: Tx): Promise<ExpenseData[]> {
    if (ids.length === 0) return [];
    const rows = await select(tx)
      .where(inArray(expenses.id, [...ids]))
      .orderBy(asc(openingDays.date), asc(expenses.id));
    return (rows as Row[]).map(toData);
  },

  /** Inserts all rows in one statement (inside the caller's transaction). Returns the ids in order. */
  async insertMany(rows: readonly NewExpense[], tx?: Tx): Promise<number[]> {
    if (rows.length === 0) return [];
    const inserted = await exec(tx)
      .insert(expenses)
      .values(rows.map((r) => ({ ...r, updatedBy: r.createdBy })))
      .returning({ id: expenses.id });
    return inserted.map((r) => r.id);
  },

  async update(id: number, changes: ExpenseChanges, updatedBy: number, tx?: Tx): Promise<void> {
    await exec(tx)
      .update(expenses)
      .set({ ...changes, updatedBy, updatedAt: new Date() })
      .where(eq(expenses.id, id));
  },

  async delete(id: number, tx?: Tx): Promise<void> {
    await exec(tx).delete(expenses).where(eq(expenses.id, id));
  },
};
