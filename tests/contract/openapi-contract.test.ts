import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { call, loginAs, resetDb } from "../support/api";

type Operation = {
  operationId: string;
  "x-roles"?: string[];
  "x-public"?: boolean;
  responses: Record<string, unknown>;
};
type Doc = { paths: Record<string, Record<string, Operation>> };

const METHODS = ["get", "put", "post", "delete", "patch"];

function operations(doc: Doc) {
  return Object.entries(doc.paths).flatMap(([path, item]) =>
    METHODS.filter((m) => item[m]).map((method) => ({ path, method, op: item[method] })),
  );
}

/** The lowest 2xx status code, i.e. the success response. */
function successStatus(op: Operation): string {
  return Object.keys(op.responses)
    .filter((s) => /^2\d\d$/.test(s))
    .sort()[0];
}

const sortedRoles = (op: Operation) => [...(op["x-roles"] ?? [])].sort();

let contract: Doc;
let generated: Doc;

beforeAll(async () => {
  await resetDb();
  contract = parse(
    readFileSync(resolve(__dirname, "../../specs/001-resultat-pr-aften/contracts/openapi.yaml"), "utf8"),
  ) as Doc;
  const { cookie } = await loginAs("manager");
  const res = await call("GET", "/openapi.json", { cookie });
  expect(res.status).toBe(200);
  generated = res.body as Doc;
});

describe("generated OpenAPI document matches contracts/openapi.yaml (research R-15)", () => {
  // Completeness (T146): with all stories built, every operation in the contract must be
  // generated – an operation in the contract that the API lacks fails here.
  it("generates all 54 operations in the contract", () => {
    const generatedIds = new Set(operations(generated).map((o) => o.op.operationId));
    const contractOps = operations(contract);
    const missing = contractOps
      .filter((c) => !generatedIds.has(c.op.operationId))
      .map((c) => `${c.method.toUpperCase()} ${c.path} (${c.op.operationId})`);
    expect(contractOps).toHaveLength(54);
    expect(missing, "operations in the contract that the API does not generate").toEqual([]);
    expect(operations(generated)).toHaveLength(contractOps.length);
  });

  it("every generated operation exists in the contract with the same details", () => {
    const contractOps = operations(contract);
    for (const { path, method, op } of operations(generated)) {
      const label = `${method.toUpperCase()} ${path}`;
      const expected = contractOps.find((c) => c.op.operationId === op.operationId);
      expect(expected, `${label} (${op.operationId}) is missing from the contract`).toBeDefined();
      expect(`${expected!.method.toUpperCase()} ${expected!.path}`, `${op.operationId}: method and path`).toBe(label);
      expect(successStatus(op), `${label}: success status`).toBe(successStatus(expected!.op));
      expect(sortedRoles(op), `${label}: x-roles`).toEqual(sortedRoles(expected!.op));
      expect(Boolean(op["x-public"]), `${label}: x-public`).toBe(Boolean(expected!.op["x-public"]));
    }
  });

  it("uses the same server base path", () => {
    expect((generated as unknown as { servers: { url: string }[] }).servers[0].url).toBe(
      (contract as unknown as { servers: { url: string }[] }).servers[0].url,
    );
  });
});
