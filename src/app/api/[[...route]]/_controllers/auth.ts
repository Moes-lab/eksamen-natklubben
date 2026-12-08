import { deleteCookie, setCookie } from "hono/cookie";
import { authService } from "@/server/services/auth.service";
import { ALL_ROLES, currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { SESSION_COOKIE } from "../_middleware/session";
import { CurrentUser, LoginRequest, toCurrentUser } from "../_schemas/auth";
import { responses } from "../_schemas/common";

// Auth (US-05, research R-07).

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "Lax" as const,
  path: "/",
  secure: process.env.COOKIE_SECURE === "true",
});

const login = defineRoute(
  { public: true },
  {
    method: "post",
    path: "/auth/login",
    operationId: "login",
    tags: ["Auth"],
    summary: "Log ind",
    "x-requirements": ["US-05", "FR-001", "NF-01"],
    request: {
      body: { required: true, content: { "application/json": { schema: LoginRequest } } },
    },
    responses: {
      200: {
        description: "Logget ind.",
        content: { "application/json": { schema: CurrentUser } },
      },
      401: responses[401],
      422: responses[422],
      429: responses[429],
    },
  },
);

const logout = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "post",
    path: "/auth/logout",
    operationId: "logout",
    tags: ["Auth"],
    summary: "Log ud",
    "x-requirements": ["US-05"],
    responses: { 204: { description: "Logget ud. Sessionen er slettet." } },
  },
);

const getCurrentUser = defineRoute(
  { roles: ALL_ROLES },
  {
    method: "get",
    path: "/auth/me",
    operationId: "getCurrentUser",
    tags: ["Auth"],
    summary: "Hent den indloggede bruger",
    "x-requirements": ["US-05"],
    responses: {
      200: {
        description: "Den indloggede bruger.",
        content: { "application/json": { schema: CurrentUser } },
      },
    },
  },
);

export const authRouter = createRouter()
  .openapi(login, async (c) => {
    const { username, password } = c.req.valid("json");
    const { token, user } = await authService.login(username, password);
    setCookie(c, SESSION_COOKIE, token, cookieOptions());
    return c.json(toCurrentUser(user), 200);
  })
  .openapi(logout, async (c) => {
    const token = c.get("sessionToken");
    if (token) await authService.logout(token);
    deleteCookie(c, SESSION_COOKIE, cookieOptions());
    return c.body(null, 204);
  })
  .openapi(getCurrentUser, (c) => c.json(toCurrentUser(currentUser(c)), 200));
