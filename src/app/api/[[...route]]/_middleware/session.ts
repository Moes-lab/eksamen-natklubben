import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { authService, type SessionUser } from "@/server/services/auth.service";

export const SESSION_COOKIE = "session";

export type AppEnv = {
  Variables: {
    /** The logged-in user, or null */
    user: SessionUser | null;
    /** The raw session token from the cookie, if the session is valid */
    sessionToken: string | null;
  };
};

/** Reads the session cookie and looks the user up via the auth service. */
export const sessionMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  const user = token ? await authService.resolveSession(token) : null;
  c.set("user", user);
  c.set("sessionToken", user ? (token ?? null) : null);
  await next();
});
