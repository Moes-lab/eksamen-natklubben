import { closingService } from "@/server/services/closing.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { Completeness, toCompletenessJson } from "../_schemas/closing";
import { DatePathParams, responses } from "../_schemas/common";
import { OpeningDay, toOpeningDayJson } from "../_schemas/opening-days";

// "Hvad mangler" and closing an evening (US-17, US-18, FR-010, FR-011, FR-019). After closing
// only the manager may change the evening's figures (Å-04).

const tags = ["Registrering"];
const roles = ["manager", "shift_manager"] as const;
const json = <T>(schema: T) => ({ "application/json": { schema } });

const getCompleteness = defineRoute(
  { roles },
  {
    method: "get",
    path: "/opening-days/{date}/completeness",
    operationId: "getCompleteness",
    tags,
    summary: "Hvad mangler, før aftenen kan afsluttes",
    description:
      "Punkterne står i fast rækkefølge. blocksClosing angiver, om punktet forhindrer afslutning. Manageren ser også personaleudgift og månedens faste udgifter.",
    "x-scope": "shift_manager: kun shift manager-scope.",
    "x-requirements": ["US-17", "FR-010", "FR-019"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Liste over manglende punkter, og om aftenen kan afsluttes.", content: json(Completeness) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const closeOpeningDay = defineRoute(
  { roles },
  {
    method: "post",
    path: "/opening-days/{date}/close",
    operationId: "closeOpeningDay",
    tags,
    summary: "Afslut aftenen",
    description:
      'Kræver komplet registrering (se data-model.md, Tilstande). Svarer 409 med listen "missing", hvis noget mangler, og 409 uden liste, hvis aftenen allerede er afsluttet.',
    "x-scope": "shift_manager: kun shift manager-scope.",
    "x-requirements": ["US-17", "FR-010"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Aftenen er afsluttet med navn og tidspunkt.", content: json(OpeningDay) },
      403: responses[403],
      404: responses[404],
      409: responses[409],
    },
  },
);

export const closingRouter = createRouter()
  .openapi(getCompleteness, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toCompletenessJson(await closingService.getCompleteness(currentUser(c), date)), 200);
  })
  .openapi(closeOpeningDay, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toOpeningDayJson(await closingService.closeOpeningDay(currentUser(c), date)), 200);
  });
