import { z } from "@hono/zod-openapi";
import type { Goal as GoalView } from "@/server/services/goal.service";
import { GoalMetric } from "./results";

// Goals per weekday (contracts/openapi.yaml, "Mål").

const WEEKDAY_MESSAGE = "Ugedagen skal være et tal fra 1 (mandag) til 7 (søndag).";

export const Goal = z
  .strictObject({
    // No coercion: the weekday comes as a number in a JSON body.
    weekday: z
      .number({ error: WEEKDAY_MESSAGE })
      .int(WEEKDAY_MESSAGE)
      .min(1, WEEKDAY_MESSAGE)
      .max(7, WEEKDAY_MESSAGE)
      .openapi({ description: "ISO-ugedag (1 = mandag … 7 = søndag)." }),
    metric: GoalMetric,
    target: z
      .number({ error: "Målet skal være et tal." })
      .int("Målet skal være et helt tal.")
      .min(0, "Målet skal være mindst 0.")
      .max(Number.MAX_SAFE_INTEGER)
      .openapi({
        description: "Antal betalende gæster (paying_guests) eller beløb i øre (contribution, full_result).",
      }),
  })
  .openapi("Goal");

export const GoalList = z
  .strictObject({
    goals: z
      .array(Goal, { error: "Målene skal være en liste." })
      .max(21, "Der kan højst være 21 mål: tre for hver ugedag."),
  })
  .openapi("GoalList");

// ---- Mapping to JSON

export function toGoalListJson(goals: readonly GoalView[]): z.infer<typeof GoalList> {
  return { goals: goals.map((g) => ({ weekday: g.weekday, metric: g.metric, target: g.target })) };
}
