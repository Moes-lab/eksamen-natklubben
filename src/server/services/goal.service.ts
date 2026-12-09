import "server-only";
import { GOAL_METRIC_LABELS, capitalize, weekdayName } from "@/lib/format";
import { goalRepository, type GoalData, type GoalMetric } from "@/server/repositories/goal.repository";
import { runInTransaction } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { ForbiddenError, ValidationError, type FieldError } from "./errors";

// Goals per weekday for paying guests, contribution and full result (US-09, FR-032,
// quickstart V11 step 3). Only the manager. The whole list is replaced at once, but only the
// differences are saved, each with its history entry (FR-030): an unchanged list writes
// nothing, and a goal keeps its id while its target changes.

export type { GoalMetric };
export type Goal = { weekday: number; metric: GoalMetric; target: number };

const key = (goal: Goal) => `${goal.weekday}:${goal.metric}`;

function toGoal(goal: Goal | GoalData): Goal {
  return { weekday: goal.weekday, metric: goal.metric, target: goal.target };
}

function assertManager(user: SessionUser) {
  if (user.role !== "manager") throw new ForbiddenError();
}

/** At most one goal per weekday and metric (data-model.md: goals, UNIK (weekday, metric)). */
function assertOnePerWeekdayAndMetric(goals: readonly Goal[]) {
  const seen = new Set<string>();
  const errors: FieldError[] = [];
  goals.forEach((goal, index) => {
    if (seen.has(key(goal))) {
      errors.push({
        path: `goals.${index}`,
        message: `${capitalize(weekdayName(goal.weekday))} har allerede et mål for ${GOAL_METRIC_LABELS[goal.metric]}.`,
      });
    }
    seen.add(key(goal));
  });
  if (errors.length > 0) throw new ValidationError(errors);
}

export const goalService = {
  /** All goals, sorted by weekday and metric. */
  async list(user: SessionUser): Promise<Goal[]> {
    assertManager(user);
    return (await goalRepository.list()).map(toGoal);
  },

  /** Replaces all goals with `goals`; an empty list removes them all. Returns the saved goals. */
  async replace(user: SessionUser, goals: readonly Goal[]): Promise<Goal[]> {
    assertManager(user);
    assertOnePerWeekdayAndMetric(goals);
    return runInTransaction(async (tx) => {
      await goalRepository.lockForReplace(tx);
      const current = await goalRepository.list(tx);
      const wanted = new Set(goals.map(key));
      const existing = new Map(current.map((goal) => [key(goal), goal]));
      const ctx = (id: number) => ({ userId: user.id, entityType: "goal", entityId: id });

      for (const old of current) {
        if (wanted.has(key(old))) continue;
        await goalRepository.delete(old.id, tx);
        await auditService.delete(ctx(old.id), toGoal(old), tx);
      }
      for (const goal of goals) {
        const old = existing.get(key(goal));
        if (!old) {
          const id = await goalRepository.create({ ...toGoal(goal), updatedBy: user.id }, tx);
          await auditService.create(ctx(id), toGoal(goal), tx);
        } else if (old.target !== goal.target) {
          await goalRepository.updateTarget(old.id, goal.target, user.id, tx);
          await auditService.update(ctx(old.id), { target: old.target }, { target: goal.target }, tx);
        }
      }
      return (await goalRepository.list(tx)).map(toGoal);
    });
  },
};
