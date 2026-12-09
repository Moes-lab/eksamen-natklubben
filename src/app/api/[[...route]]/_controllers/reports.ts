import { compareService } from "@/server/services/compare.service";
import { defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import { CompareQuery, CompareReport } from "../_schemas/stats";

// Comparisons of evenings (US-24, FR-026, FR-028). The period report is in results.ts.

const tags = ["Resultater og rapporter"];
const json = <T>(schema: T) => ({ "application/json": { schema } });

const compareNights = defineRoute(
  { roles: ["manager", "booker"] },
  {
    method: "get",
    path: "/reports/compare",
    operationId: "compareNights",
    tags,
    summary: "Sammenlign aftener på samme ugedag eller pr. arrangør",
    description: "Angiv weekday, organizerId eller begge.",
    "x-requirements": ["US-24", "FR-026", "FR-028"],
    request: { query: CompareQuery },
    responses: {
      200: { description: "Aftenerne side om side.", content: json(CompareReport) },
      403: responses[403],
      422: responses[422],
    },
  },
);

export const reportsRouter = createRouter().openapi(compareNights, async (c) => {
  return c.json(await compareService.compareNights(c.req.valid("query")), 200);
});
