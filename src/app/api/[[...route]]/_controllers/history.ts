import { historyService } from "@/server/services/history.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { DatePathParams, responses } from "../_schemas/common";
import { HistoryList, HistoryQuery, toHistoryListJson } from "../_schemas/history";

// An evening's history (US-06, FR-030, FR-031). Only the manager reads it.

const tags = ["Historik"];
const json = <T>(schema: T) => ({ "application/json": { schema } });

const getHistory = defineRoute(
  { roles: ["manager"] },
  {
    method: "get",
    path: "/opening-days/{date}/history",
    operationId: "getHistory",
    tags,
    summary: "Hvem har registreret og rettet aftenens tal og hvornår",
    description:
      "Poster for datoen og ændringer i samme måned, der påvirker andelen af faste udgifter. Nyeste først. Hver post har de rå værdier og den samme post i ord (subject, fieldLabel, oldText, newText).",
    "x-requirements": ["US-06", "FR-030", "FR-031"],
    request: { params: DatePathParams, query: HistoryQuery },
    responses: {
      200: { description: "Historikposter.", content: json(HistoryList) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

export const historyRouter = createRouter().openapi(getHistory, async (c) => {
  const { date } = c.req.valid("param");
  const page = c.req.valid("query");
  return c.json(toHistoryListJson(await historyService.getHistory(currentUser(c), date, page)), 200);
});
