import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import type { Context } from "hono";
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

// Swagger UI comes from a CDN, so the version is fixed and the browser checks each file with
// Subresource Integrity: a changed file on the CDN is refused instead of running with the
// user's session (OWASP A03/A08, docs/security-review.md). The hashes are SHA-384 of the
// files in the npm package swagger-ui-dist@5.36.0. A new version needs new hashes.
const SWAGGER_UI = "https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0";
const SWAGGER_UI_INTEGRITY = {
  script: "sha384-fUpRgC19yPykTqzdrUbdAg8NTiu16NEKf9U12J+IJWCg8/1mEI8f2+PEIz60Wyd+",
  stylesheet: "sha384-z/AtSaOHGn5MJ5auAHXUypohywlIWLBZo1jeGmhdpVIbCnFhxAH92cwdV41oyINc",
};
const swaggerUIHtml = () => `
  <div id="swagger-ui"></div>
  <link rel="stylesheet" href="${SWAGGER_UI}/swagger-ui.css" integrity="${SWAGGER_UI_INTEGRITY.stylesheet}" crossorigin="anonymous" />
  <script src="${SWAGGER_UI}/swagger-ui-bundle.js" integrity="${SWAGGER_UI_INTEGRITY.script}" crossorigin="anonymous"></script>
  <script>
    window.onload = () => {
      window.ui = SwaggerUIBundle({ dom_id: "#swagger-ui", url: "/api/v1/openapi.json" });
    };
  </script>`;

v1.get("/openapi.json", requireAuth, (c) => c.json(getOpenApiDocument()));
v1.get(
  "/docs",
  requireAuth,
  swaggerUI({ url: "/api/v1/openapi.json", title: "Natklubben API", manuallySwaggerUIHtml: swaggerUIHtml }),
);

/**
 * The CSRF check (research R-09) lets a changing request that is form-like or has no body
 * through only from the app itself. Browsers prove that with Sec-Fetch-Site: same-origin; other
 * clients (curl, scripts) send Origin. Hono's default compares Origin with the URL the server
 * sees, which in the container is http://0.0.0.0:3000 – not the address the users reach – so
 * Origin is compared with the public host of the request: X-Forwarded-Host behind a reverse
 * proxy, else Host. A page on another site cannot set either header: the browser sets Host, and
 * X-Forwarded-Host would need a CORS preflight, which the API never answers.
 */
function isOwnOrigin(origin: string, c: Context): boolean {
  if (origin === new URL(c.req.url).origin) return true;
  const host = (c.req.header("x-forwarded-host") ?? c.req.header("host"))?.split(",")[0]?.trim();
  if (!host) return false;
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    // Parsed the same way, so "natklub.example:443" equals the origin https://natklub.example.
    return url.host === new URL(`${url.protocol}//${host}`).host;
  } catch {
    return false;
  }
}

export const app = new OpenAPIHono<AppEnv>({ defaultHook }).basePath("/api");

app.use("*", secureHeaders());
// Hono's csrf() compares Origin with the origin of the request URL by default. Next's
// standalone server builds that URL from HOSTNAME (0.0.0.0 in the Docker image), so a
// request from http://localhost:3000 without Sec-Fetch-Site (e.g. a DELETE from the E2E
// API helper or an older browser) was refused with 403. APP_ORIGIN names the origin(s)
// users reach the app on, comma separated; without it the default check applies.
const allowedOrigins = (process.env.APP_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);
app.use("*", csrf({
  origin: (origin, c) => allowedOrigins.includes(origin) || isOwnOrigin(origin, c),
}));
app.use("*", sessionMiddleware);
app.onError(onError);
app.notFound(notFound);

app.route("/v1", v1);
