import { OpenAPIHono } from "@hono/zod-openapi";
import type { AppEnv } from "./session";
import { defaultHook } from "./validation";

/** Creates a router with the shared validation hook. Used by every controller. */
export function createRouter() {
  return new OpenAPIHono<AppEnv>({ defaultHook });
}
