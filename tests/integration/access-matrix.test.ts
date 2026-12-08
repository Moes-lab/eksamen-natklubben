import { beforeAll, describe, expect, it } from "vitest";
import { call, createUser, loginWith, resetDb } from "../support/api";

// SC-007: the role matrix is checked against the generated OpenAPI document, so
// operations from later stories are covered automatically.

type Operation = {
  operationId: string;
  "x-roles"?: string[];
  "x-public"?: boolean;
};
type Doc = { paths: Record<string, Record<string, Operation>> };

const METHODS = ["get", "put", "post", "delete", "patch"] as const;
const ROLES = ["manager", "shift_manager", "booker"] as const;

/** A concrete path: path parameters get a plausible value. */
function concretePath(path: string): string {
  return path.replace(/\{(\w+)\}/g, (_, name: string) =>
    name === "date" ? "2026-01-03" : name === "month" ? "2026-01" : "1",
  );
}

let operations: { method: string; path: string; op: Operation }[] = [];
const cookies = {} as Record<(typeof ROLES)[number], string>;

beforeAll(async () => {
  await resetDb();
  for (const role of ROLES) {
    const { username, password } = await createUser(role, {
      mustChangePassword: false,
    });
    cookies[role] = await loginWith(username, password);
  }
  const res = await call("GET", "/openapi.json", { cookie: cookies.manager });
  const doc = res.body as Doc;
  operations = Object.entries(doc.paths).flatMap(([path, item]) =>
    METHODS.filter((m) => item[m]).map((method) => ({
      method: method.toUpperCase(),
      path,
      op: item[method]!,
    })),
  );
});

/** Sends the request with an empty JSON object as body for operations that take a body. */
function send(method: string, path: string, cookie?: string) {
  return call(method, concretePath(path), {
    cookie,
    body: method === "GET" || method === "DELETE" ? undefined : {},
  });
}

describe("access matrix from the generated OpenAPI document", () => {
  it("covers operations", () => {
    expect(operations.length).toBeGreaterThan(10);
    for (const { op } of operations)
      expect(op["x-roles"] || op["x-public"]).toBeTruthy();
  });

  it("gives 401 without login, except for public operations", async () => {
    for (const { method, path, op } of operations) {
      if (op["x-public"]) continue;
      const res = await send(method, path);
      expect(res.status, `${op.operationId} ${method} ${path}`).toBe(401);
    }
  });

  it("gives 403 to every role outside x-roles", async () => {
    for (const { method, path, op } of operations) {
      for (const role of ROLES) {
        if (op["x-public"] || op["x-roles"]?.includes(role)) continue;
        const res = await send(method, path, cookies[role]);
        expect(res.status, `${op.operationId} as ${role}`).toBe(403);
      }
    }
  });

  it("never gives 401 or 403 to a role in x-roles", async () => {
    for (const { method, path, op } of operations) {
      for (const role of op["x-roles"] ?? []) {
        // Skip operations with side effects on the session itself
        if (op.operationId === "logout") continue;
        const res = await send(
          method,
          path,
          cookies[role as (typeof ROLES)[number]],
        );
        expect(
          [401, 403],
          `${op.operationId} as ${role}: ${res.status}`,
        ).not.toContain(res.status);
      }
    }
  });
});
