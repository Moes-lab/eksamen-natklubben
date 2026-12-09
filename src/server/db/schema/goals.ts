import "server-only";
import { sql } from "drizzle-orm";
import { bigint, check, integer, pgTable, smallint, unique } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { timestamps } from "./columns";
import { goalMetric } from "./enums";

// data-model.md: goals (US-09, FR-032). At most one goal per weekday and metric, so a
// complete set is 7 × 3 = 21 goals. `target` is a number of paying guests or an amount in øre.
export const goals = pgTable(
  "goals",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** ISO weekday: 1 = Monday … 7 = Sunday */
    weekday: smallint("weekday").notNull(),
    metric: goalMetric("metric").notNull(),
    target: bigint("target", { mode: "number" }).notNull(),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    unique("goals_weekday_metric_key").on(t.weekday, t.metric),
    check("goals_weekday", sql`${t.weekday} BETWEEN 1 AND 7`),
    check("goals_target", sql`${t.target} >= 0`),
  ],
);

export type GoalRow = typeof goals.$inferSelect;
