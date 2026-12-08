import type { Hook } from "@hono/zod-openapi";
import { problemResponse } from "./problem";
import type { AppEnv } from "./session";

type Issue = { path: PropertyKey[]; message: string };

/** Field errors from a Zod error, e.g. { path: "amountOre", message: "…" }. */
export function fieldErrors(issues: readonly Issue[]) {
  return issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "(body)",
    message: issue.message,
  }));
}

/** Shared defaultHook: validation errors become 422 problem+json with a field list. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const defaultHook: Hook<any, AppEnv, any, any> = (result, c) => {
  if (!result.success) {
    return problemResponse(c, {
      type: "/problems/validation",
      title: "Ugyldige værdier",
      status: 422,
      errors: fieldErrors(result.error.issues),
    });
  }
};
