import { openingDayService } from "@/server/services/opening-day.service";
import { ALL_ROLES, currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { DatePathParams, responses } from "../_schemas/common";
import {
  OpeningDay,
  OpeningDayCreate,
  OpeningDayList,
  OpeningDaySearchQuery,
  OpeningDayUpdate,
  toOpeningDayJson,
  toSummaryJson,
} from "../_schemas/opening-days";

// Opening days (US-19, US-21, US-22, US-25, FR-004–FR-006).

const tags = ["Åbningsdage"];
const json = <T>(schema: T) => ({ "application/json": { schema } });

const searchOpeningDays = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/opening-days",
    operationId: "searchOpeningDays",
    tags,
    summary: "Søg i og list åbningsdage",
    description: "Nyeste først. Uden filtre vises de seneste åbningsdage.",
    "x-scope": "shift_manager: kun åbningsdage i shift manager-scope.",
    "x-requirements": ["US-21", "US-16", "FR-023", "FR-016"],
    request: { query: OpeningDaySearchQuery },
    responses: {
      200: { description: "Åbningsdage, der matcher filtrene.", content: json(OpeningDayList) },
      422: responses[422],
    },
  },
);

const createOpeningDay = defineRoute(
  { roles: ["manager", "booker", "shift_manager"] },
  {
    method: "post",
    path: "/opening-days",
    operationId: "createOpeningDay",
    tags,
    summary: "Opret åbningsdag, evt. med events og lineup",
    description: "Aldersgrænsen foreslås ud fra ugedagen, hvis den ikke angives.",
    "x-scope": "shift_manager: kun dato ≤ driftsdato (antagelse, clarify Q2).",
    "x-requirements": ["US-19", "FR-004", "FR-005"],
    request: { body: { required: true, content: json(OpeningDayCreate) } },
    responses: {
      201: { description: "Åbningsdagen er oprettet.", content: json(OpeningDay) },
      403: responses[403],
      409: responses[409],
      422: responses[422],
    },
  },
);

const getOpeningDay = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/opening-days/{date}",
    operationId: "getOpeningDay",
    tags,
    summary: "Hent åbningsdag med events og status",
    "x-scope": "shift_manager: kun åbningsdage i shift manager-scope.",
    "x-requirements": ["US-22", "FR-004", "FR-024"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Åbningsdagen.", content: json(OpeningDay) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const updateOpeningDay = defineRoute(
  { roles: ["manager", "booker", "shift_manager"] },
  {
    method: "patch",
    path: "/opening-days/{date}",
    operationId: "updateOpeningDay",
    tags,
    summary: "Ret aldersgrænse, entrépris eller særlige forhold",
    "x-scope":
      "booker: alle felter, mens dagen er planned, derefter kun særlige forhold. shift_manager: kun aldersgrænse og entrépris i shift manager-scope.",
    "x-requirements": ["US-25", "FR-004", "FR-006"],
    request: {
      params: DatePathParams,
      body: { required: true, content: json(OpeningDayUpdate) },
    },
    responses: {
      200: { description: "Opdateret åbningsdag.", content: json(OpeningDay) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const deleteOpeningDay = defineRoute(
  { roles: ["manager", "booker"] },
  {
    method: "delete",
    path: "/opening-days/{date}",
    operationId: "deleteOpeningDay",
    tags,
    summary: "Slet en planlagt åbningsdag uden registreringer",
    description:
      "Events og lineup slettes med. En afsluttet aften eller en aften med indtægter, gæstetal, kasseopgørelse, night report eller udgifter giver 409. Sletningen står i historikken.",
    "x-requirements": ["US-19", "FR-004"],
    request: { params: DatePathParams },
    responses: {
      204: { description: "Slettet." },
      403: responses[403],
      404: responses[404],
      409: responses[409],
      422: responses[422],
    },
  },
);

export const openingDaysRouter = createRouter()
  .openapi(searchOpeningDays, async (c) => {
    const result = await openingDayService.search(currentUser(c), c.req.valid("query"));
    return c.json({ ...result, items: result.items.map(toSummaryJson) }, 200);
  })
  .openapi(createOpeningDay, async (c) => {
    const day = await openingDayService.create(currentUser(c), c.req.valid("json"));
    return c.json(toOpeningDayJson(day), 201);
  })
  .openapi(getOpeningDay, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toOpeningDayJson(await openingDayService.get(currentUser(c), date)), 200);
  })
  .openapi(updateOpeningDay, async (c) => {
    const { date } = c.req.valid("param");
    const day = await openingDayService.update(currentUser(c), date, c.req.valid("json"));
    return c.json(toOpeningDayJson(day), 200);
  })
  .openapi(deleteOpeningDay, async (c) => {
    const { date } = c.req.valid("param");
    await openingDayService.delete(currentUser(c), date);
    return c.body(null, 204);
  });
