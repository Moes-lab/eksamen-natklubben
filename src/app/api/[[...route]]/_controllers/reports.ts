import { z } from "@hono/zod-openapi";
import { compareService } from "@/server/services/compare.service";
import { exportService } from "@/server/services/export.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import { MonthQuery } from "../_schemas/fixed-costs";
import {
  BeforeAfterQuery,
  BeforeAfterReport,
  CompareQuery,
  CompareReport,
  StaffingReport,
} from "../_schemas/stats";

// Comparisons of evenings: side by side (US-24, FR-026), before and after a change (US-04,
// FR-027) and the basis for staffing (US-12, FR-029), optionally without evenings with special
// conditions (FR-028), and the month's figures as a CSV file (US-10, FR-033). The period
// report is in results.ts.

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

const compareBeforeAfter = defineRoute(
  { roles: ["manager"] },
  {
    method: "get",
    path: "/reports/before-after",
    operationId: "compareBeforeAfter",
    tags,
    summary: "Mål effekten af en ændring (samme ugedag før og efter)",
    description:
      "Perioden efter skal begynde efter perioden før, og hver periode må højst være 366 dage. " +
      "Kun aftener til og med driftsdatoen tæller med.",
    "x-requirements": ["US-04", "FR-027", "FR-028"],
    request: { query: BeforeAfterQuery },
    responses: {
      200: { description: "Nøgletal for de to perioder.", content: json(BeforeAfterReport) },
      403: responses[403],
      422: responses[422],
    },
  },
);

const getStaffingReport = defineRoute(
  { roles: ["manager"] },
  {
    method: "get",
    path: "/reports/staffing",
    operationId: "getStaffingReport",
    tags,
    summary: "Tidligere sammenlignelige aftener som grundlag for bemanding",
    description: "Angiv weekday, organizerId eller begge. Kun aftener til og med driftsdatoen tæller med.",
    "x-requirements": ["US-12", "FR-029", "FR-028"],
    request: { query: CompareQuery },
    responses: {
      200: { description: "Aftener med gæstetal, barsalg og personaleudgift.", content: json(StaffingReport) },
      403: responses[403],
      422: responses[422],
    },
  },
);

const exportMonth = defineRoute(
  { roles: ["manager"] },
  {
    method: "get",
    path: "/reports/monthly-export",
    operationId: "exportMonth",
    tags,
    summary: "Månedens tal som CSV til månedsregnskabet",
    description:
      "UTF-8 med BOM og semikolon som skilletegn, så filen åbner korrekt i dansk Excel. Én linje " +
      "pr. åbningsdag og en totallinje. Beløb i kroner med komma (fx 26050,00). Kolonner: dato; " +
      "ugedag; events; entré; indebar; udebar; garderobe; omsætning i alt; én kolonne pr. " +
      "udgiftskategori; aftenens udgifter; dækningsbidrag; andel faste udgifter; fuldt resultat.",
    "x-requirements": ["US-10", "FR-033"],
    request: { query: MonthQuery },
    responses: {
      200: {
        description: "CSV-fil.",
        headers: {
          "Content-Disposition": {
            description: 'attachment; filename="natklubben-2026-01.csv"',
            schema: { type: "string" },
          },
        },
        content: { "text/csv": { schema: z.string() } },
      },
      403: responses[403],
      422: responses[422],
    },
  },
);

export const reportsRouter = createRouter()
  .openapi(compareNights, async (c) => {
    return c.json(await compareService.compareNights(c.req.valid("query")), 200);
  })
  .openapi(compareBeforeAfter, async (c) => {
    return c.json(await compareService.compareBeforeAfter(c.req.valid("query")), 200);
  })
  .openapi(getStaffingReport, async (c) => {
    return c.json(await compareService.getStaffingReport(c.req.valid("query")), 200);
  })
  .openapi(exportMonth, async (c) => {
    const { month } = c.req.valid("query");
    const file = await exportService.monthlyCsv(currentUser(c), month);
    return c.body(file.content, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "no-store",
    });
  });
