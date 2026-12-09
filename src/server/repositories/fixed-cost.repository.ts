import "server-only";
import { and, asc, count, eq, gte, lt, sql } from "drizzle-orm";
import { expenseCategories, fixedCosts, openingDays, users } from "@/server/db/schema";
import type { ExpenseGroup } from "@/server/db/schema/enums";
import type { UserRefData } from "./opening-day.repository";
import { exec, type Tx } from "./tx";

// Fixed costs per month (data-model.md: fixed_costs). The only place with SQL for them.
// `month` is always the first day of the month, "YYYY-MM-01".

export type FixedCostData = {
  id: number;
  /** YYYY-MM-01 */
  month: string;
  category: { id: number; name: string; group: ExpenseGroup };
  amountOre: number;
  note: string | null;
  updatedBy: UserRefData;
  updatedAt: Date;
};

/** One row to insert (data-model.md: fixed_costs.*). */
export type NewFixedCost = {
  month: string;
  categoryId: number;
  amountOre: number;
  note: string | null;
  updatedBy: number;
};

export type FixedCostChanges = Partial<Pick<NewFixedCost, "amountOre" | "note">>;

const columns = {
  id: fixedCosts.id,
  month: fixedCosts.month,
  categoryId: expenseCategories.id,
  categoryName: expenseCategories.name,
  categoryGroup: expenseCategories.group,
  amountOre: fixedCosts.amountOre,
  note: fixedCosts.note,
  updatedById: users.id,
  updatedByUsername: users.username,
  updatedByDisplayName: users.displayName,
  updatedAt: fixedCosts.updatedAt,
};

type Row = {
  id: number;
  month: string;
  categoryId: number;
  categoryName: string;
  categoryGroup: ExpenseGroup;
  amountOre: number;
  note: string | null;
  updatedById: number;
  updatedByUsername: string;
  updatedByDisplayName: string | null;
  updatedAt: Date;
};

function toData(r: Row): FixedCostData {
  return {
    id: r.id,
    month: r.month,
    category: { id: r.categoryId, name: r.categoryName, group: r.categoryGroup },
    amountOre: r.amountOre,
    note: r.note,
    updatedBy: { id: r.updatedById, username: r.updatedByUsername, displayName: r.updatedByDisplayName },
    updatedAt: r.updatedAt,
  };
}

function select(tx?: Tx) {
  return exec(tx)
    .select(columns)
    .from(fixedCosts)
    .innerJoin(expenseCategories, eq(expenseCategories.id, fixedCosts.categoryId))
    .innerJoin(users, eq(users.id, fixedCosts.updatedBy));
}

/** "2026-12-01" → "2027-01-01" */
export function nextMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return m === 12 ? `${year + 1}-01-01` : `${year}-${String(m + 1).padStart(2, "0")}-01`;
}

export const fixedCostRepository = {
  /** The month's fixed costs sorted by category name. */
  async listForMonth(month: string, tx?: Tx): Promise<FixedCostData[]> {
    const rows = await select(tx)
      .where(eq(fixedCosts.month, month))
      .orderBy(asc(sql`lower(${expenseCategories.name})`), asc(fixedCosts.id));
    return (rows as Row[]).map(toData);
  },

  async findById(id: number, tx?: Tx): Promise<FixedCostData | undefined> {
    const [row] = await select(tx).where(eq(fixedCosts.id, id)).limit(1);
    return row ? toData(row as Row) : undefined;
  },

  /** The id of the month's fixed cost in the category, if any (one per category per month). */
  async findIdByMonthAndCategory(month: string, categoryId: number, tx?: Tx): Promise<number | undefined> {
    const [row] = await exec(tx)
      .select({ id: fixedCosts.id })
      .from(fixedCosts)
      .where(and(eq(fixedCosts.month, month), eq(fixedCosts.categoryId, categoryId)))
      .limit(1);
    return row?.id;
  },

  /** Inserts the row (inside the caller's transaction) and returns its id. */
  async create(row: NewFixedCost, tx?: Tx): Promise<number> {
    const [inserted] = await exec(tx).insert(fixedCosts).values(row).returning({ id: fixedCosts.id });
    return inserted.id;
  },

  async update(id: number, changes: FixedCostChanges, updatedBy: number, tx?: Tx): Promise<void> {
    await exec(tx)
      .update(fixedCosts)
      .set({ ...changes, updatedBy, updatedAt: new Date() })
      .where(eq(fixedCosts.id, id));
  },

  async delete(id: number, tx?: Tx): Promise<void> {
    await exec(tx).delete(fixedCosts).where(eq(fixedCosts.id, id));
  },

  /** The number of opening days in the month (the fixed costs are split on them). */
  async countOpeningDays(month: string, tx?: Tx): Promise<number> {
    const [{ n }] = await exec(tx)
      .select({ n: count() })
      .from(openingDays)
      .where(and(gte(openingDays.date, month), lt(openingDays.date, nextMonth(month))));
    return n;
  },
};
