import { fixedCostService } from "@/server/services/fixed-cost.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import {
  FixedCost,
  FixedCostCreate,
  FixedCostIdParams,
  FixedCostMonth,
  FixedCostUpdate,
  MonthQuery,
  toFixedCostJson,
  toFixedCostMonthJson,
} from "../_schemas/fixed-costs";

// Fixed costs per month and the share per opening day (FR-037). Only the manager.

const tags = ["Faste udgifter"];
const roles = ["manager"] as const;
const json = <T>(schema: T) => ({ "application/json": { schema } });

const getFixedCostsForMonth = defineRoute(
  { roles },
  {
    method: "get",
    path: "/fixed-costs",
    operationId: "getFixedCostsForMonth",
    tags,
    summary: "Månedens faste udgifter og andel pr. åbningsdag",
    "x-requirements": ["FR-037"],
    request: { query: MonthQuery },
    responses: {
      200: { description: "Faste udgifter for måneden.", content: json(FixedCostMonth) },
      403: responses[403],
      422: responses[422],
    },
  },
);

const createFixedCost = defineRoute(
  { roles },
  {
    method: "post",
    path: "/fixed-costs",
    operationId: "createFixedCost",
    tags,
    summary: "Registrér fast udgift for en måned",
    "x-requirements": ["FR-037", "FR-015"],
    request: { body: { required: true, content: json(FixedCostCreate) } },
    responses: {
      201: { description: "Den faste udgift er registreret.", content: json(FixedCost) },
      403: responses[403],
      404: responses[404],
      409: responses[409],
      422: responses[422],
    },
  },
);

const updateFixedCost = defineRoute(
  { roles },
  {
    method: "patch",
    path: "/fixed-costs/{fixedCostId}",
    operationId: "updateFixedCost",
    tags,
    summary: "Ret fast udgift",
    "x-requirements": ["FR-037"],
    request: { params: FixedCostIdParams, body: { required: true, content: json(FixedCostUpdate) } },
    responses: {
      200: { description: "Opdateret fast udgift.", content: json(FixedCost) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const deleteFixedCost = defineRoute(
  { roles },
  {
    method: "delete",
    path: "/fixed-costs/{fixedCostId}",
    operationId: "deleteFixedCost",
    tags,
    summary: "Slet fast udgift",
    "x-requirements": ["FR-037"],
    request: { params: FixedCostIdParams },
    responses: {
      204: { description: "Slettet. Sletningen står i historikken." },
      403: responses[403],
      404: responses[404],
    },
  },
);

export const fixedCostsRouter = createRouter()
  .openapi(getFixedCostsForMonth, async (c) => {
    const { month } = c.req.valid("query");
    return c.json(toFixedCostMonthJson(await fixedCostService.getForMonth(currentUser(c), month)), 200);
  })
  .openapi(createFixedCost, async (c) => {
    const created = await fixedCostService.create(currentUser(c), c.req.valid("json"));
    return c.json(toFixedCostJson(created), 201);
  })
  .openapi(updateFixedCost, async (c) => {
    const { fixedCostId } = c.req.valid("param");
    const saved = await fixedCostService.update(currentUser(c), fixedCostId, c.req.valid("json"));
    return c.json(toFixedCostJson(saved), 200);
  })
  .openapi(deleteFixedCost, async (c) => {
    const { fixedCostId } = c.req.valid("param");
    await fixedCostService.delete(currentUser(c), fixedCostId);
    return c.body(null, 204);
  });
