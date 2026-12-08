import { createRoute, type RouteConfig } from "@hono/zod-openapi";
import { createMiddleware } from "hono/factory";
import type { Role } from "@/server/services/auth.service";
import { ForbiddenError, UnauthenticatedError } from "@/server/services/errors";
import type { AppEnv } from "./session";

// Each route declares its roles in one place (research R-08). defineRoute writes them to
// the OpenAPI document as x-roles (or x-public) and adds the matching middleware, so the
// documentation and the access check cannot drift apart.

/** 401 without a valid session. */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.get("user")) throw new UnauthenticatedError();
  await next();
});

/** 403 if the user's role is not one of `roles`. */
export const requireRole = (roles: readonly Role[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get("user");
    if (!user) throw new UnauthenticatedError();
    if (!roles.includes(user.role)) throw new ForbiddenError();
    await next();
  });

export const ALL_ROLES = ["manager", "shift_manager", "booker"] as const satisfies readonly Role[];

type Access = { roles: readonly Role[] } | { public: true };

/** The logged-in user inside a protected handler (requireAuth has run). */
export function currentUser(c: { get: (key: "user") => AppEnv["Variables"]["user"] }) {
  const user = c.get("user");
  if (!user) throw new UnauthenticatedError();
  return user;
}

export function defineRoute<const R extends Omit<RouteConfig, "middleware" | "security">>(
  access: Access,
  route: R,
) {
  if ("public" in access) {
    return createRoute({ ...route, security: [], "x-public": true });
  }
  return createRoute({
    ...route,
    "x-roles": [...access.roles],
    middleware: [requireAuth, requireRole(access.roles)] as const,
  });
}
