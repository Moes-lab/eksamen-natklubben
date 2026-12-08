import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openingDayService } from "@/server/services/opening-day.service";
import { call, loginAs, resetDb } from "../support/api";

beforeEach(resetDb);
afterEach(() => vi.restoreAllMocks());

describe("problem+json errors", () => {
  it("gives 422 with errors for an invalid date", async () => {
    const { cookie } = await loginAs("manager");
    const res = await call("GET", "/opening-days/ikke-en-dato", { cookie });

    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors.length).toBeGreaterThan(0);
    expect(res.body.errors[0]).toHaveProperty("path");
    expect(res.body.errors[0]).toHaveProperty("message");
  });

  it("gives 404 problem+json for an unknown route", async () => {
    const res = await call("GET", "/findes-ikke");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(res.body).toMatchObject({ status: 404 });
  });

  it("translates a postgres.js connection error to 503 without a stack trace", async () => {
    const { cookie } = await loginAs("manager");
    const error = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
      code: "ECONNREFUSED",
    });
    vi.spyOn(openingDayService, "search").mockRejectedValue(error);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await call("GET", "/opening-days", { cookie });

    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(res.body.title).toBe("Databasen svarer ikke lige nu. Prøv igen om lidt.");
    const raw = JSON.stringify(res.body);
    expect(raw).not.toMatch(/stack|ECONNREFUSED|127\.0\.0\.1|\bat \w+/);
  });

  it("also recognises a connection error wrapped in a cause (Drizzle)", async () => {
    const { cookie } = await loginAs("manager");
    const wrapped = new Error("Failed query", {
      cause: Object.assign(new Error("connection closed"), { code: "CONNECTION_CLOSED" }),
    });
    vi.spyOn(openingDayService, "search").mockRejectedValue(wrapped);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await call("GET", "/opening-days", { cookie });
    expect(res.status).toBe(503);
  });

  it("gives 500 without details for an unexpected error", async () => {
    const { cookie } = await loginAs("manager");
    vi.spyOn(openingDayService, "search").mockRejectedValue(new Error("secret internal detail"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await call("GET", "/opening-days", { cookie });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret internal detail");
  });
});
