import { resultService } from "@/server/services/result.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { DatePathParams, responses } from "../_schemas/common";
import {
  PeriodReport,
  PeriodReportQuery,
  ResultBreakdown,
  toPeriodReportJson,
  toResultJson,
} from "../_schemas/results";

// The result of an opening day and the period report behind the dashboard (US-01, US-02,
// US-03, US-11). Only the manager sees results (Å-12).

const tags = ["Resultater og rapporter"];
const roles = ["manager"] as const;
const json = <T>(schema: T) => ({ "application/json": { schema } });

const getResult = defineRoute(
  { roles },
  {
    method: "get",
    path: "/opening-days/{date}/result",
    operationId: "getResult",
    tags,
    summary: "Dækningsbidrag og fuldt resultat for én åbningsdag",
    description: "Beregnes ud fra de nyeste tal ved hvert kald (research R-13).",
    "x-requirements": ["US-01", "US-02", "US-11", "US-13", "FR-018", "FR-019", "FR-020", "FR-022", "FR-034", "FR-037"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Resultatet fordelt på poster.", content: json(ResultBreakdown) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const getPeriodReport = defineRoute(
  { roles },
  {
    method: "get",
    path: "/reports/period",
    operationId: "getPeriodReport",
    tags,
    summary: "Alle åbningsdage i en periode med resultat og totaler (dashboard)",
    description:
      "Grundlag for dashboardets KPI-kort, søjlediagram, linjegraf og tabel (research R-12). Perioden må højst være 366 dage.",
    "x-requirements": ["US-03", "US-11", "US-09", "FR-021", "FR-022", "FR-032"],
    request: { query: PeriodReportQuery },
    responses: {
      200: { description: "Én række pr. åbningsdag (ældste først) og totaler.", content: json(PeriodReport) },
      403: responses[403],
      422: responses[422],
    },
  },
);

export const resultsRouter = createRouter()
  .openapi(getResult, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toResultJson(await resultService.getResult(currentUser(c), date)), 200);
  })
  .openapi(getPeriodReport, async (c) => {
    const query = c.req.valid("query");
    const report = await resultService.getPeriodReport(currentUser(c), {
      ...query,
      excludeSpecial: query.excludeSpecial ?? false,
    });
    return c.json(toPeriodReportJson(report), 200);
  });
