import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { goals, type GoalRow } from "@/server/db/schema";
import { exec, type Tx } from "./tx";

// Goals per weekday (data-model.md: goals). The only place with SQL for them.

export type GoalMetric = GoalRow["metric"];

export type GoalData = { id: number; weekday: number; metric: GoalMetric; target: number };

/** One row to insert (data-model.md: goals.*). */
export type NewGoal = { weekday: number; metric: GoalMetric; target: number; updatedBy: number };

const columns = { id: goals.id, weekday: goals.weekday, metric: goals.metric, target: goals.target };

export const goalRepository = {
  /** All goals, sorted by weekday and metric (enum order: paying_guests, contribution, full_result). */
  async list(tx?: Tx): Promise<GoalData[]> {
    return exec(tx).select(columns).from(goals).orderBy(asc(goals.weekday), asc(goals.metric));
  },

  /**
   * Until the transaction ends, other replacements of the goals wait, so two at the same time
   * cannot add the same goal twice. Reading the goals does not wait.
   */
  async lockForReplace(tx: Tx): Promise<void> {
    await tx.execute(sql`LOCK TABLE ${goals} IN EXCLUSIVE MODE`);
  },

  /** Inserts the goal (inside the caller's transaction) and returns its id. */
  async create(row: NewGoal, tx?: Tx): Promise<number> {
    const [inserted] = await exec(tx).insert(goals).values(row).returning({ id: goals.id });
    return inserted.id;
  },

  async updateTarget(id: number, target: number, updatedBy: number, tx?: Tx): Promise<void> {
    await exec(tx).update(goals).set({ target, updatedBy, updatedAt: new Date() }).where(eq(goals.id, id));
  },

  async delete(id: number, tx?: Tx): Promise<void> {
    await exec(tx).delete(goals).where(eq(goals.id, id));
  },
};
