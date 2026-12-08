import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { call, auditLog, getDb, loginAs, resetDb } from "../support/api";

beforeEach(resetDb);

describe("audit_log is append-only (FR-030)", () => {
  async function insertEntry() {
    await getDb().insert(auditLog).values({
      action: "create",
      entityType: "test",
      entityId: "1",
      newValue: { a: 1 },
    });
  }

  it("rejects UPDATE", async () => {
    await insertEntry();
    await expect(
      getDb().update(auditLog).set({ entityType: "changed" }).where(eq(auditLog.entityId, "1")),
    ).rejects.toThrow();
    const [row] = await getDb().select().from(auditLog);
    expect(row.entityType).toBe("test");
  });

  it("rejects DELETE", async () => {
    await insertEntry();
    await expect(getDb().delete(auditLog)).rejects.toThrow();
    expect(await getDb().select().from(auditLog)).toHaveLength(1);
  });

  it("allows TRUNCATE, which the tests use to reset", async () => {
    await insertEntry();
    await getDb().execute(sql`TRUNCATE TABLE audit_log RESTART IDENTITY`);
    expect(await getDb().select().from(auditLog)).toHaveLength(0);
  });
});

describe("creating an opening day", () => {
  it("writes a history entry with user, time and new value", async () => {
    const { cookie, user } = await loginAs("manager");
    const before = Date.now();
    const res = await call("POST", "/opening-days", { cookie, body: { date: "2030-01-04" } });
    expect(res.status).toBe(201);

    const entries = await getDb()
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityType, "opening_day"));
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(entry).toMatchObject({
      action: "create",
      userId: user.id,
      openingDayDate: "2030-01-04",
      affectsMonth: "2030-01-01",
    });
    expect(entry.occurredAt.getTime()).toBeGreaterThanOrEqual(before - 5000);
    expect(entry.newValue).toMatchObject({ date: "2030-01-04", ageLimit: 21, status: "planned" });
  });
});
