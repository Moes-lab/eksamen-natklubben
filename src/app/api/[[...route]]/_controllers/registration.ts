import { registrationService } from "@/server/services/registration.service";
import { ALL_ROLES, currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { DatePathParams, responses } from "../_schemas/common";
import {
  CashCount,
  CashCountInput,
  GuestCounts,
  GuestCountsInput,
  NightReport,
  NightReportInput,
  Revenue,
  RevenueInput,
  RevenueList,
  RevenuePathParams,
  toCashCountJson,
  toGuestCountsJson,
  toNightReportJson,
  toRevenueJson,
  toRevenueListJson,
} from "../_schemas/registration";

// Registration of an evening (US-14, US-15, US-16, FR-007–FR-009, FR-035, FR-036).

const tags = ["Registrering"];
const json = <T>(schema: T) => ({ "application/json": { schema } });
const WRITE_ROLES = ["manager", "shift_manager"] as const;

const getRevenues = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/opening-days/{date}/revenues",
    operationId: "getRevenues",
    tags,
    summary: "Aftenens indtægter pr. kilde",
    description: "Returnerer altid alle fire kilder. Ikke-registrerede kilder har status not_registered.",
    "x-scope": "shift_manager: kun shift manager-scope.",
    "x-requirements": ["US-14", "US-22", "FR-007", "FR-016"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Indtægter pr. kilde.", content: json(RevenueList) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const putRevenue = defineRoute(
  { roles: WRITE_ROLES },
  {
    method: "put",
    path: "/opening-days/{date}/revenues/{source}",
    operationId: "putRevenue",
    tags,
    summary: "Registrér eller ret én indtægtskilde",
    description:
      "Idempotent: der findes højst én registrering pr. kilde pr. aften (FR-007). status closed tæller 0 kr. status missing kræver en begrundelse og gør resultatet foreløbigt.",
    "x-scope": "shift_manager: kun shift manager-scope. Afsluttede dage: kun manager.",
    "x-requirements": ["US-14", "US-18", "FR-007", "FR-011", "FR-015", "FR-035"],
    request: {
      params: RevenuePathParams,
      body: { required: true, content: json(RevenueInput) },
    },
    responses: {
      200: { description: "Den gemte indtægt.", content: json(Revenue) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const getGuestCounts = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/opening-days/{date}/guest-counts",
    operationId: "getGuestCounts",
    tags,
    summary: "Aftenens gæstetal pr. kategori",
    "x-scope": "shift_manager: kun shift manager-scope.",
    "x-requirements": ["US-15", "US-22", "FR-008"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Gæstetal. Felter er null, hvis de ikke er registreret.", content: json(GuestCounts) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const putGuestCounts = defineRoute(
  { roles: WRITE_ROLES },
  {
    method: "put",
    path: "/opening-days/{date}/guest-counts",
    operationId: "putGuestCounts",
    tags,
    summary: "Registrér eller ret gæstetal",
    "x-scope": "shift_manager: kun shift manager-scope. Afsluttede dage: kun manager.",
    "x-requirements": ["US-15", "US-18", "FR-008", "FR-015", "FR-017"],
    request: {
      params: DatePathParams,
      body: { required: true, content: json(GuestCountsInput) },
    },
    responses: {
      200: { description: "De gemte gæstetal med totaler.", content: json(GuestCounts) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const getCashCount = defineRoute(
  { roles: WRITE_ROLES },
  {
    method: "get",
    path: "/opening-days/{date}/cash-count",
    operationId: "getCashCount",
    tags,
    summary: "Indebarens kasseopgørelse",
    "x-scope": "shift_manager: kun shift manager-scope.",
    "x-requirements": ["FR-036"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Kasseopgørelsen. Felter er null, hvis de ikke er registreret.", content: json(CashCount) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const putCashCount = defineRoute(
  { roles: WRITE_ROLES },
  {
    method: "put",
    path: "/opening-days/{date}/cash-count",
    operationId: "putCashCount",
    tags,
    summary: "Registrér eller ret kasseopgørelsen",
    description: "Kassedifferencen må være negativ. Kasseopgørelsen indgår ikke i resultatet.",
    "x-scope": "shift_manager: kun shift manager-scope. Afsluttede dage: kun manager.",
    "x-requirements": ["FR-036", "FR-015"],
    request: {
      params: DatePathParams,
      body: { required: true, content: json(CashCountInput) },
    },
    responses: {
      200: { description: "Den gemte kasseopgørelse.", content: json(CashCount) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const getNightReport = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/opening-days/{date}/night-report",
    operationId: "getNightReport",
    tags,
    summary: "Aftenens night report",
    "x-scope": "shift_manager: kun shift manager-scope.",
    "x-requirements": ["US-16", "US-22", "FR-009", "FR-024"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Night reporten. exists er false, hvis den ikke er udfyldt.", content: json(NightReport) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const putNightReport = defineRoute(
  { roles: WRITE_ROLES },
  {
    method: "put",
    path: "/opening-days/{date}/night-report",
    operationId: "putNightReport",
    tags,
    summary: "Udfyld eller ret night reporten",
    description: "Event, arrangør og lineup rettes via events-operationerne.",
    "x-scope": "shift_manager: kun shift manager-scope. Afsluttede dage: kun manager.",
    "x-requirements": ["US-16", "US-18", "FR-009"],
    request: {
      params: DatePathParams,
      body: { required: true, content: json(NightReportInput) },
    },
    responses: {
      200: { description: "Den gemte night report.", content: json(NightReport) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

export const registrationRouter = createRouter()
  .openapi(getRevenues, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toRevenueListJson(await registrationService.getRevenues(currentUser(c), date)), 200);
  })
  .openapi(putRevenue, async (c) => {
    const { date, source } = c.req.valid("param");
    const saved = await registrationService.putRevenue(currentUser(c), date, source, c.req.valid("json"));
    return c.json(toRevenueJson(saved), 200);
  })
  .openapi(getGuestCounts, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toGuestCountsJson(await registrationService.getGuestCounts(currentUser(c), date)), 200);
  })
  .openapi(putGuestCounts, async (c) => {
    const { date } = c.req.valid("param");
    const saved = await registrationService.putGuestCounts(currentUser(c), date, c.req.valid("json"));
    return c.json(toGuestCountsJson(saved), 200);
  })
  .openapi(getCashCount, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toCashCountJson(await registrationService.getCashCount(currentUser(c), date)), 200);
  })
  .openapi(putCashCount, async (c) => {
    const { date } = c.req.valid("param");
    const saved = await registrationService.putCashCount(currentUser(c), date, c.req.valid("json"));
    return c.json(toCashCountJson(saved), 200);
  })
  .openapi(getNightReport, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toNightReportJson(await registrationService.getNightReport(currentUser(c), date)), 200);
  })
  .openapi(putNightReport, async (c) => {
    const { date } = c.req.valid("param");
    const saved = await registrationService.putNightReport(currentUser(c), date, c.req.valid("json"));
    return c.json(toNightReportJson(saved), 200);
  });
