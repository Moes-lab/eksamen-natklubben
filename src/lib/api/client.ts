import createClient, { type Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";

// Typed REST client for the UI (research R-11). Components never talk to the database.

export type FieldError = components["schemas"]["FieldError"];
export type MissingItem = components["schemas"]["MissingItem"];
export type CurrentUser = components["schemas"]["CurrentUser"];
export type Role = components["schemas"]["Role"];

/** A problem+json response turned into an Error (RFC 9457, Danish `title`). */
export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail?: string;
  readonly errors: FieldError[];
  readonly missing: MissingItem[];
  /** Seconds from the Retry-After header (429), if present. */
  readonly retryAfter?: number;

  constructor(
    status: number,
    problem: Partial<components["schemas"]["ProblemDetails"]> = {},
    retryAfter?: number,
  ) {
    const title = problem.title ?? "Der opstod en fejl. Prøv igen.";
    super(title);
    this.name = "ApiError";
    this.status = status;
    this.title = title;
    this.detail = problem.detail;
    this.errors = problem.errors ?? [];
    this.missing = problem.missing ?? [];
    this.retryAfter = retryAfter;
  }
}

export const LOGIN_PATH = "/login";

// 401 anywhere except the login call itself means the session is gone: go to /login.
const redirectOnUnauthorized: Middleware = {
  onResponse({ request, response }) {
    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !new URL(request.url).pathname.endsWith("/auth/login") &&
      window.location.pathname !== LOGIN_PATH
    ) {
      // Hard navigation on purpose: it also drops all cached query data, and there is no
      // React tree to call useRouter() from in this module.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(LOGIN_PATH);
    }
    return undefined;
  },
};

export const api = createClient<paths>({ baseUrl: "/api/v1" });
api.use(redirectOnUnauthorized);

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Returns `data` or throws an ApiError built from the problem+json body. */
export async function unwrap<T>(request: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (response.ok) return data as T;
  const retryAfter = Number(response.headers.get("Retry-After"));
  throw new ApiError(
    response.status,
    error && typeof error === "object" ? (error as Partial<components["schemas"]["ProblemDetails"]>) : {},
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  );
}
