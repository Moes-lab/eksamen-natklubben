import { openingDayService } from "@/server/services/opening-day.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { DatePathParams, responses } from "../_schemas/common";
import { Event, EventIdParams, EventInput, EventUpdate, toEventJson } from "../_schemas/opening-days";

// Events and lineup (US-16, US-19, US-20, FR-005, FR-009).

const tags = ["Events"];
const roles = ["manager", "booker", "shift_manager"] as const;
const scope = "booker: kun planlagte dage. shift_manager: kun shift manager-scope.";
const json = <T>(schema: T) => ({ "application/json": { schema } });

const addEvent = defineRoute(
  { roles },
  {
    method: "post",
    path: "/opening-days/{date}/events",
    operationId: "addEvent",
    tags,
    summary: "Tilføj event (fx early event eller koncert) til åbningsdagen",
    "x-scope": scope,
    "x-requirements": ["US-19", "US-16", "FR-005", "FR-009"],
    request: { params: DatePathParams, body: { required: true, content: json(EventInput) } },
    responses: {
      201: { description: "Eventet er oprettet.", content: json(Event) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const updateEvent = defineRoute(
  { roles },
  {
    method: "patch",
    path: "/events/{eventId}",
    operationId: "updateEvent",
    tags,
    summary: "Ret event, arrangør eller lineup (fx ved afbud)",
    "x-scope": scope,
    "x-requirements": ["US-16", "US-20", "FR-009"],
    request: { params: EventIdParams, body: { required: true, content: json(EventUpdate) } },
    responses: {
      200: { description: "Opdateret event.", content: json(Event) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const deleteEvent = defineRoute(
  { roles },
  {
    method: "delete",
    path: "/events/{eventId}",
    operationId: "deleteEvent",
    tags,
    summary: "Fjern event fra åbningsdagen",
    "x-scope": scope,
    "x-requirements": ["US-16", "FR-009"],
    request: { params: EventIdParams },
    responses: {
      204: { description: "Fjernet." },
      403: responses[403],
      404: responses[404],
    },
  },
);

export const eventsRouter = createRouter()
  .openapi(addEvent, async (c) => {
    const { date } = c.req.valid("param");
    const event = await openingDayService.addEvent(currentUser(c), date, c.req.valid("json"));
    return c.json(toEventJson(event), 201);
  })
  .openapi(updateEvent, async (c) => {
    const { eventId } = c.req.valid("param");
    const event = await openingDayService.updateEvent(currentUser(c), eventId, c.req.valid("json"));
    return c.json(toEventJson(event), 200);
  })
  .openapi(deleteEvent, async (c) => {
    const { eventId } = c.req.valid("param");
    await openingDayService.deleteEvent(currentUser(c), eventId);
    return c.body(null, 204);
  });
