import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  LockedError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
  type FieldError,
  type MissingItem,
} from "@/server/services/errors";
import { logSecurityEvent } from "@/server/services/security-log";
import type { AppEnv } from "./session";

// Maps errors to application/problem+json (RFC 9457) with Danish text (research R-09).
// No stack traces and no secrets in responses or logs.

export const DB_UNAVAILABLE_MESSAGE = "Databasen svarer ikke lige nu. Prøv igen om lidt.";

type Problem = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: FieldError[];
  missing?: MissingItem[];
};

export function problemResponse(c: Context, problem: Problem, headers?: Record<string, string>) {
  return c.body(JSON.stringify(problem), problem.status as ContentfulStatusCode, {
    "Content-Type": "application/problem+json",
    ...headers,
  });
}

// Error codes from postgres.js and Node when the database cannot be reached.
const CONNECTION_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "57P01", // admin_shutdown
  "57P03", // cannot_connect_now
]);

/** Walks the cause chain (Drizzle wraps driver errors) and returns all codes found. */
function errorCodes(error: unknown): string[] {
  const codes: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    if (typeof current === "object") {
      const code = (current as { code?: unknown }).code;
      if (typeof code === "string") codes.push(code);
      const errors = (current as { errors?: unknown }).errors;
      if (Array.isArray(errors)) codes.push(...errors.flatMap(errorCodes));
      current = (current as { cause?: unknown }).cause;
    } else break;
  }
  return codes;
}

export function isDatabaseUnavailable(error: unknown): boolean {
  return errorCodes(error).some((code) => CONNECTION_CODES.has(code));
}

function fromDomainError(error: DomainError): { problem: Problem; headers?: Record<string, string> } {
  if (error instanceof UnauthenticatedError)
    return { problem: { type: "/problems/unauthorized", title: error.message, status: 401 } };
  if (error instanceof ForbiddenError)
    return { problem: { type: "/problems/forbidden", title: error.message, status: 403 } };
  if (error instanceof NotFoundError)
    return { problem: { type: "/problems/not-found", title: error.message, status: 404 } };
  if (error instanceof ConflictError)
    return {
      problem: {
        type: "/problems/conflict",
        title: error.message,
        status: 409,
        ...(error.missing ? { missing: error.missing } : {}),
      },
    };
  if (error instanceof ValidationError)
    return {
      problem: { type: "/problems/validation", title: error.message, status: 422, errors: error.errors },
    };
  if (error instanceof LockedError)
    return {
      problem: { type: "/problems/locked", title: error.message, status: 429 },
      headers: { "Retry-After": String(error.retryAfterSeconds) },
    };
  return { problem: { type: "/problems/internal", title: "Der skete en fejl.", status: 500 } };
}

export const onError: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof DomainError) {
    if (error instanceof ForbiddenError) {
      // A role outside x-roles or data outside the role's scope (OWASP A01/A09).
      const user = c.get("user");
      logSecurityEvent(
        `access denied: user ${user?.username ?? "?"} (${user?.role ?? "?"}) ${c.req.method} ${c.req.path}`,
      );
    }
    const { problem, headers } = fromDomainError(error);
    return problemResponse(c, problem, headers);
  }

  if (isDatabaseUnavailable(error)) {
    console.error("[api] database unavailable", errorCodes(error).join(","));
    return problemResponse(c, { type: "/problems/unavailable", title: DB_UNAVAILABLE_MESSAGE, status: 503 });
  }

  if (errorCodes(error).includes("23505")) {
    return problemResponse(c, { type: "/problems/conflict", title: "Findes allerede.", status: 409 });
  }

  if (error instanceof HTTPException) {
    const status = error.status;
    // The only 403 HTTPException comes from the CSRF check (csrf() in _hono.ts).
    if (status === 403) logSecurityEvent(`request refused (wrong origin): ${c.req.method} ${c.req.path}`);
    const title =
      status === 403 ? "Anmodningen blev afvist (forkert oprindelse)." : error.message || "Fejl i anmodningen.";
    return problemResponse(c, { type: "/problems/http", title, status });
  }

  // Only the message is logged: no stack in the response, no request body in the logs.
  console.error("[api] unexpected error:", error instanceof Error ? error.message : String(error));
  return problemResponse(c, { type: "/problems/internal", title: "Der skete en uventet fejl.", status: 500 });
};

export const notFound: NotFoundHandler = (c) =>
  problemResponse(c, { type: "/problems/not-found", title: "Findes ikke.", status: 404 });
