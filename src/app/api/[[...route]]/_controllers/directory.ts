import { directoryService } from "@/server/services/directory.service";
import { statsService } from "@/server/services/stats.service";
import { DjStats, OrganizerStats, StatsQuery } from "../_schemas/stats";
import { ALL_ROLES, currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import {
  Dj,
  DjIdParams,
  DjInput,
  DjUpdate,
  NameInput,
  NameQuery,
  Organizer,
  OrganizerIdParams,
  toDjJson,
  toOrganizerJson,
} from "../_schemas/directory";

// Organizers and DJs (US-19, FR-005) and their key figures (US-23, FR-025).

const tags = ["Arrangører og DJs"];
const json = <T>(schema: T) => ({ "application/json": { schema } });

const listOrganizers = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/organizers",
    operationId: "listOrganizers",
    tags,
    summary: "List arrangører",
    "x-requirements": ["US-19", "FR-005"],
    request: { query: NameQuery },
    responses: {
      200: { description: "Arrangører sorteret efter navn.", content: json(Organizer.array()) },
    },
  },
);

const createOrganizer = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "post",
    path: "/organizers",
    operationId: "createOrganizer",
    tags,
    summary: "Opret arrangør",
    "x-requirements": ["US-19", "FR-005"],
    request: { body: { required: true, content: json(NameInput) } },
    responses: {
      201: { description: "Arrangøren er oprettet.", content: json(Organizer) },
      409: responses[409],
      422: responses[422],
    },
  },
);

const updateOrganizer = defineRoute(
  { roles: ["manager", "booker"] },
  {
    method: "patch",
    path: "/organizers/{organizerId}",
    operationId: "updateOrganizer",
    tags,
    summary: "Omdøb arrangør",
    "x-requirements": ["US-19", "FR-005"],
    request: { params: OrganizerIdParams, body: { required: true, content: json(NameInput) } },
    responses: {
      200: { description: "Opdateret arrangør.", content: json(Organizer) },
      403: responses[403],
      404: responses[404],
      409: responses[409],
      422: responses[422],
    },
  },
);

const listDjs = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/djs",
    operationId: "listDjs",
    tags,
    summary: "List DJs",
    "x-requirements": ["US-19", "FR-005"],
    request: { query: NameQuery },
    responses: { 200: { description: "DJs sorteret efter navn.", content: json(Dj.array()) } },
  },
);

const createDj = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "post",
    path: "/djs",
    operationId: "createDj",
    tags,
    summary: "Opret DJ",
    "x-requirements": ["US-19", "FR-005"],
    request: { body: { required: true, content: json(DjInput) } },
    responses: {
      201: { description: "DJ'en er oprettet.", content: json(Dj) },
      409: responses[409],
      422: responses[422],
    },
  },
);

const updateDj = defineRoute(
  { roles: ["manager", "booker"] },
  {
    method: "patch",
    path: "/djs/{djId}",
    operationId: "updateDj",
    tags,
    summary: "Ret DJ (navn, lokal eller international)",
    "x-requirements": ["US-19", "FR-005"],
    request: { params: DjIdParams, body: { required: true, content: json(DjUpdate) } },
    responses: {
      200: { description: "Opdateret DJ.", content: json(Dj) },
      403: responses[403],
      404: responses[404],
      409: responses[409],
      422: responses[422],
    },
  },
);

const getOrganizerStats = defineRoute(
  { roles: ["manager", "booker"] },
  {
    method: "get",
    path: "/organizers/{organizerId}/stats",
    operationId: "getOrganizerStats",
    tags,
    summary: "Nøgletal for en arrangør på tværs af aftener",
    description:
      "Bygger på arrangørens tidligere aftener, dvs. til og med driftsdatoen. Kommende aftener findes med søgningen.",
    "x-requirements": ["US-23", "FR-025", "FR-028"],
    request: { params: OrganizerIdParams, query: StatsQuery },
    responses: {
      200: { description: "Nøgletal og arrangørens aftener (nyeste først).", content: json(OrganizerStats) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const getDjStats = defineRoute(
  { roles: ["manager", "booker"] },
  {
    method: "get",
    path: "/djs/{djId}/stats",
    operationId: "getDjStats",
    tags,
    summary: "Nøgletal for en DJ på tværs af aftener",
    description:
      "Bygger på DJ'ens tidligere aftener, dvs. til og med driftsdatoen. Kommende aftener findes med søgningen.",
    "x-requirements": ["US-23", "FR-025", "FR-028"],
    request: { params: DjIdParams, query: StatsQuery },
    responses: {
      200: { description: "Nøgletal og DJ'ens aftener (nyeste først).", content: json(DjStats) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

export const directoryRouter = createRouter()
  .openapi(getOrganizerStats, async (c) => {
    const { organizerId } = c.req.valid("param");
    return c.json(await statsService.organizerStats(organizerId, c.req.valid("query")), 200);
  })
  .openapi(getDjStats, async (c) => {
    const { djId } = c.req.valid("param");
    return c.json(await statsService.djStats(djId, c.req.valid("query")), 200);
  })
  .openapi(listOrganizers, async (c) => {
    const { q } = c.req.valid("query");
    return c.json((await directoryService.listOrganizers(q)).map(toOrganizerJson), 200);
  })
  .openapi(createOrganizer, async (c) => {
    const { name } = c.req.valid("json");
    const organizer = await directoryService.createOrganizer(currentUser(c), name);
    return c.json(toOrganizerJson(organizer), 201);
  })
  .openapi(updateOrganizer, async (c) => {
    const { organizerId } = c.req.valid("param");
    const { name } = c.req.valid("json");
    const organizer = await directoryService.updateOrganizer(currentUser(c), organizerId, name);
    return c.json(toOrganizerJson(organizer), 200);
  })
  .openapi(listDjs, async (c) => {
    const { q } = c.req.valid("query");
    return c.json((await directoryService.listDjs(q)).map(toDjJson), 200);
  })
  .openapi(createDj, async (c) => {
    const dj = await directoryService.createDj(currentUser(c), c.req.valid("json"));
    return c.json(toDjJson(dj), 201);
  })
  .openapi(updateDj, async (c) => {
    const { djId } = c.req.valid("param");
    const dj = await directoryService.updateDj(currentUser(c), djId, c.req.valid("json"));
    return c.json(toDjJson(dj), 200);
  });
