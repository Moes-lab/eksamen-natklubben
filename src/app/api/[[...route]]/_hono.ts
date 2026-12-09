import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import { authRouter } from "./_controllers/auth";
import { closingRouter } from "./_controllers/closing";
import { directoryRouter } from "./_controllers/directory";
import { eventsRouter } from "./_controllers/events";
import { expenseCategoriesRouter } from "./_controllers/expense-categories";
import { expensesRouter } from "./_controllers/expenses";
import { fixedCostsRouter } from "./_controllers/fixed-costs";
import { goalsRouter } from "./_controllers/goals";
import { historyRouter } from "./_controllers/history";
import { openingDaysRouter } from "./_controllers/opening-days";
import { registrationRouter } from "./_controllers/registration";
import { reportsRouter } from "./_controllers/reports";
import { resultsRouter } from "./_controllers/results";
import { usersRouter } from "./_controllers/users";
import { requireAuth } from "./_middleware/define-route";
import { notFound, onError } from "./_middleware/problem";
import { createRouter } from "./_middleware/router";
import { sessionMiddleware, type AppEnv } from "./_middleware/session";
import { defaultHook } from "./_middleware/validation";

// The REST API (research R-02): one Hono app under /api, versioned under /api/v1.
// Each controller exports a router that is mounted with one line below.

export const OPENAPI_INFO = {
  title: "Natklubben – resultat pr. åbningsdag",
  version: "1.0.0",
  description: "REST API'et bag brugerfladen (feature 001-resultat-pr-aften).",
} as const;

const v1 = createRouter();

v1.openAPIRegistry.registerComponent("securitySchemes", "sessionCookie", {
  type: "apiKey",
  in: "cookie",
  name: "session",
  description: "Sættes af POST /auth/login. HttpOnly, SameSite=Lax og Secure i drift.",
});

// ---- Controllers (one line each)
v1.route("/", authRouter);
v1.route("/", openingDaysRouter);
v1.route("/", eventsRouter);
v1.route("/", directoryRouter);
v1.route("/", registrationRouter);
v1.route("/", closingRouter);
v1.route("/", expensesRouter);
v1.route("/", expenseCategoriesRouter);
v1.route("/", fixedCostsRouter);
v1.route("/", resultsRouter);
v1.route("/", reportsRouter);
v1.route("/", goalsRouter);
v1.route("/", historyRouter);
v1.route("/", usersRouter);

// ---- Documentation, behind login (constitution IV)
export function getOpenApiDocument() {
  return v1.getOpenAPI31Document({
    openapi: "3.1.0",
    info: OPENAPI_INFO,
    servers: [{ url: "/api/v1" }],
    security: [{ sessionCookie: [] }],
  });
}

v1.get("/openapi.json", requireAuth, (c) => c.json(getOpenApiDocument()));
v1.get("/docs", requireAuth, swaggerUI({ url: "/api/v1/openapi.json", title: "Natklubben API" }));

export const app = new OpenAPIHono<AppEnv>({ defaultHook }).basePath("/api");

app.use("*", secureHeaders());
app.use("*", csrf());
app.use("*", sessionMiddleware);
app.onError(onError);
app.notFound(notFound);

app.route("/v1", v1);
