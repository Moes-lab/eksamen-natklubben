import { goalService } from "@/server/services/goal.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import { GoalList, toGoalListJson } from "../_schemas/goals";

// Goals per weekday (US-09, FR-032). Only the manager. The dashboard and the evening's
// result mark the evenings below a goal (getPeriodReport, getResult).

const tags = ["Mål"];
const roles = ["manager"] as const;
const requirements = ["US-09", "FR-032"];
const json = <T>(schema: T) => ({ "application/json": { schema } });

const listGoals = defineRoute(
  { roles },
  {
    method: "get",
    path: "/goals",
    operationId: "listGoals",
    tags,
    summary: "Mål pr. ugedag",
    "x-requirements": requirements,
    responses: {
      200: { description: "Alle mål.", content: json(GoalList) },
      403: responses[403],
    },
  },
);

const replaceGoals = defineRoute(
  { roles },
  {
    method: "put",
    path: "/goals",
    operationId: "replaceGoals",
    tags,
    summary: "Erstat alle mål",
    description: "En tom liste fjerner alle mål.",
    "x-requirements": requirements,
    request: { body: { required: true, content: json(GoalList) } },
    responses: {
      200: { description: "De gemte mål.", content: json(GoalList) },
      403: responses[403],
      422: responses[422],
    },
  },
);

export const goalsRouter = createRouter()
  .openapi(listGoals, async (c) => {
    return c.json(toGoalListJson(await goalService.list(currentUser(c))), 200);
  })
  .openapi(replaceGoals, async (c) => {
    const { goals } = c.req.valid("json");
    return c.json(toGoalListJson(await goalService.replace(currentUser(c), goals)), 200);
  });
