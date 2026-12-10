import { count } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { driftsdato } from "@/lib/driftsdato";
import { seedDemo } from "@/server/db/demo-seed";
import { call, getDb, loginAs, openingDays, resetDb, users, type Json } from "../support/api";

// T157: the demo seed (T155) gives a believable data set, and every closed evening is
// complete according to the same rules the closing flow uses.

const TODAY = driftsdato();
const PASSWORD = "demo-password-123";

let manager: Awaited<ReturnType<typeof loginAs>>;
let first: { inserted: boolean; openingDays: number };
let days: Array<{ date: string; status: string }>;

const completeness = (date: string) =>
  call("GET", `/opening-days/${date}/completeness`, { cookie: manager.cookie });

async function dayCount() {
  const [row] = await getDb().select({ n: count() }).from(openingDays);
  return row.n;
}

beforeAll(async () => {
  await resetDb();
  manager = await loginAs("manager");
  first = await seedDemo(getDb(), { today: TODAY, password: PASSWORD });
  days = await getDb().select({ date: openingDays.date, status: openingDays.status }).from(openingDays);
}, 60_000);

describe("seedDemo (T155)", () => {
  it("inserts more than 30 opening days and the four demo users", async () => {
    expect(first.inserted).toBe(true);
    expect(first.openingDays).toBeGreaterThan(30);
    expect(await dayCount()).toBe(first.openingDays);

    const names = (await getDb().select({ username: users.username }).from(users)).map((u) => u.username);
    for (const name of ["demo.manager", "demo.shift", "demo.booker", "demo.inaktiv"]) {
      expect(names).toContain(name);
    }
  });

  it("rejects a too short password", async () => {
    await expect(seedDemo(getDb(), { today: TODAY, password: "short" })).rejects.toThrow();
  });

  it("makes every closed evening complete", async () => {
    const closed = days.filter((d) => d.status === "closed");
    expect(closed.length).toBeGreaterThan(20);
    for (const { date } of closed) {
      const res = await completeness(date);
      expect(res.status, date).toBe(200);
      const blocking = res.body.missing.filter((m: Json) => m.blocksClosing);
      expect(blocking, date).toEqual([]);
    }
  }, 120_000);

  it("leaves planned evenings in the recent past with blocking missing items", async () => {
    const window = days.filter(
      (d) => d.status === "planned" && d.date <= TODAY && d.date >= new Date(Date.parse(TODAY) - 2 * 86400000).toISOString().slice(0, 10),
    );
    for (const { date } of window) {
      const res = await completeness(date);
      expect(res.body.missing.some((m: Json) => m.blocksClosing), date).toBe(true);
    }
  });

  it("answers the result endpoint for a closed evening", async () => {
    const date = days.filter((d) => d.status === "closed").map((d) => d.date).sort()[5];
    const res = await call("GET", `/opening-days/${date}/result`, { cookie: manager.cookie });
    expect(res.status).toBe(200);
  });

  it("is idempotent: a second run inserts nothing", async () => {
    const before = await dayCount();
    const second = await seedDemo(getDb(), { today: TODAY, password: PASSWORD });
    expect(second).toEqual({ inserted: false, openingDays: 0 });
    expect(await dayCount()).toBe(before);
  });
});
