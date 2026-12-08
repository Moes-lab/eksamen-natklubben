import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  call,
  createUser,
  getDb,
  loginAs,
  loginWith,
  resetDb,
  sessions,
  TEST_PASSWORD,
  users,
} from "../support/api";

beforeEach(resetDb);

const NEW_PASSWORD = "another-password-456";

async function managerCookie() {
  return loginAs("manager");
}

async function create(cookie: string, body: Record<string, unknown>) {
  return call("POST", "/users", { cookie, body });
}

describe("createUser", () => {
  it("stores the username in lower case, rejects a duplicate in other case and allows login", async () => {
    const { cookie } = await managerCookie();
    const res = await create(cookie, {
      username: "Shift1",
      displayName: "Aften",
      role: "shift_manager",
      initialPassword: "start-password-123",
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      username: "shift1",
      role: "shift_manager",
      isActive: true,
      mustChangePassword: true,
    });
    expect(res.body).not.toHaveProperty("passwordHash");

    const dup = await create(cookie, {
      username: "SHIFT1",
      role: "booker",
      initialPassword: "start-password-123",
    });
    expect(dup.status).toBe(409);

    const login = await call("POST", "/auth/login", {
      body: { username: "Shift1", password: "start-password-123" },
    });
    expect(login.status).toBe(200);
    expect(login.body.mustChangePassword).toBe(true);
  });

  it("gives 422 for a password under 12 characters", async () => {
    const { cookie } = await managerCookie();
    const res = await create(cookie, {
      username: "booker1",
      role: "booker",
      initialPassword: "short",
    });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].path).toBe("initialPassword");
  });

  it("gives 422 for an invalid username", async () => {
    const { cookie } = await managerCookie();
    const res = await create(cookie, {
      username: "a b",
      role: "booker",
      initialPassword: "start-password-123",
    });
    expect(res.status).toBe(422);
  });
});

describe("listUsers", () => {
  it("lists inactive users too and never exposes hashes", async () => {
    const { cookie } = await managerCookie();
    const { user } = await createUser("booker");
    await call("PATCH", `/users/${user.id}`, {
      cookie,
      body: { isActive: false },
    });
    const res = await call("GET", "/users", { cookie });
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(
      res.body.find((u: { id: number }) => u.id === user.id).isActive,
    ).toBe(false);
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash/);
  });
});

describe("updateUser", () => {
  it("changes role and display name", async () => {
    const { cookie } = await managerCookie();
    const { user } = await createUser("booker");
    const res = await call("PATCH", `/users/${user.id}`, {
      cookie,
      body: { role: "shift_manager", displayName: "Ny Vagt" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      role: "shift_manager",
      displayName: "Ny Vagt",
    });
  });

  it("gives 404 for an unknown user and 422 for an empty body", async () => {
    const { cookie, user } = await managerCookie();
    expect(
      (
        await call("PATCH", "/users/9999", {
          cookie,
          body: { isActive: false },
        })
      ).status,
    ).toBe(404);
    expect(
      (await call("PATCH", `/users/${user.id}`, { cookie, body: {} })).status,
    ).toBe(422);
  });

  it("deactivation deletes sessions, rejects login and keeps the history", async () => {
    const { cookie } = await managerCookie();
    const target = await createUser("shift_manager");
    const targetCookie = await loginWith(target.username, target.password);
    expect(
      (await call("GET", "/auth/me", { cookie: targetCookie })).status,
    ).toBe(200);

    const res = await call("PATCH", `/users/${target.user.id}`, {
      cookie,
      body: { isActive: false },
    });
    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);

    expect(
      await getDb()
        .select()
        .from(sessions)
        .where(eq(sessions.userId, target.user.id)),
    ).toHaveLength(0);
    expect(
      (await call("GET", "/auth/me", { cookie: targetCookie })).status,
    ).toBe(401);
    const login = await call("POST", "/auth/login", {
      body: { username: target.username, password: target.password },
    });
    expect(login.status).toBe(401);
    // The user row is kept
    expect(
      await getDb().select().from(users).where(eq(users.id, target.user.id)),
    ).toHaveLength(1);

    const reactivated = await call("PATCH", `/users/${target.user.id}`, {
      cookie,
      body: { isActive: true },
    });
    expect(reactivated.status).toBe(200);
    await loginWith(target.username, target.password);
  });

  it("cannot deactivate or demote the last active manager (409)", async () => {
    const { cookie, user } = await managerCookie();
    const deactivate = await call("PATCH", `/users/${user.id}`, {
      cookie,
      body: { isActive: false },
    });
    expect(deactivate.status).toBe(409);
    const demote = await call("PATCH", `/users/${user.id}`, {
      cookie,
      body: { role: "booker" },
    });
    expect(demote.status).toBe(409);

    // With a second manager it works
    const second = await createUser("manager");
    const ok = await call("PATCH", `/users/${second.user.id}`, {
      cookie,
      body: { role: "booker" },
    });
    expect(ok.status).toBe(200);
    const stillLast = await call("PATCH", `/users/${user.id}`, {
      cookie,
      body: { isActive: false },
    });
    expect(stillLast.status).toBe(409);
  });

  it("a new password from the manager must be changed at next login", async () => {
    const { cookie } = await managerCookie();
    const target = await createUser("booker");
    const res = await call("PATCH", `/users/${target.user.id}`, {
      cookie,
      body: { newPassword: "reset-password-789" },
    });
    expect(res.status).toBe(200);
    expect(res.body.mustChangePassword).toBe(true);
    const login = await call("POST", "/auth/login", {
      body: { username: target.username, password: "reset-password-789" },
    });
    expect(login.status).toBe(200);
  });
});

describe("login lock", () => {
  it("5 failed logins give 429 with Retry-After, also with the right password, until the lock expires", async () => {
    const { username, password, user } = await createUser("booker");
    for (let i = 0; i < 5; i++) {
      expect(
        (
          await call("POST", "/auth/login", {
            body: { username, password: "wrong-password-123" },
          })
        ).status,
      ).toBe(401);
    }
    const locked = await call("POST", "/auth/login", {
      body: { username, password },
    });
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);

    // Simulate that the lock has expired
    await getDb()
      .update(users)
      .set({ lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(users.id, user.id));
    expect(
      (await call("POST", "/auth/login", { body: { username, password } }))
        .status,
    ).toBe(200);
  });
});

describe("changePassword and mustChangePassword", () => {
  it("blocks every other operation with 403 until the password is changed", async () => {
    const { username, password } = await createUser("manager", {
      mustChangePassword: true,
    });
    const cookie = await loginWith(username, password);

    expect(
      (await call("GET", "/auth/me", { cookie })).body.mustChangePassword,
    ).toBe(true);
    expect((await call("GET", "/users", { cookie })).status).toBe(403);
    expect((await call("GET", "/opening-days", { cookie })).status).toBe(403);

    const changed = await call("POST", "/auth/password", {
      cookie,
      body: { currentPassword: password, newPassword: NEW_PASSWORD },
    });
    expect(changed.status).toBe(204);

    expect(
      (await call("GET", "/auth/me", { cookie })).body.mustChangePassword,
    ).toBe(false);
    expect((await call("GET", "/users", { cookie })).status).toBe(200);
    await loginWith(username, NEW_PASSWORD);
  });

  it("logout is allowed while the password must be changed", async () => {
    const { username, password } = await createUser("booker", {
      mustChangePassword: true,
    });
    const cookie = await loginWith(username, password);
    expect((await call("POST", "/auth/logout", { cookie })).status).toBe(204);
  });

  it("logs other sessions out but keeps the current one", async () => {
    const { username, password } = await createUser("booker");
    const first = await loginWith(username, password);
    const second = await loginWith(username, password);

    const res = await call("POST", "/auth/password", {
      cookie: first,
      body: { currentPassword: password, newPassword: NEW_PASSWORD },
    });
    expect(res.status).toBe(204);
    expect((await call("GET", "/auth/me", { cookie: first })).status).toBe(200);
    expect((await call("GET", "/auth/me", { cookie: second })).status).toBe(
      401,
    );
  });

  it("gives 422 for a wrong current password and a too short new password", async () => {
    const { username, password } = await createUser("booker");
    const cookie = await loginWith(username, password);
    const wrong = await call("POST", "/auth/password", {
      cookie,
      body: {
        currentPassword: "not-the-password-1",
        newPassword: NEW_PASSWORD,
      },
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.errors[0].path).toBe("currentPassword");
    const short = await call("POST", "/auth/password", {
      cookie,
      body: { currentPassword: password, newPassword: "short" },
    });
    expect(short.status).toBe(422);
  });
});

describe("history (SC-008)", () => {
  it("createUser and updateUser write history entries without passwords or hashes", async () => {
    const { cookie } = await managerCookie();
    const created = await create(cookie, {
      username: "hist1",
      role: "booker",
      initialPassword: "start-password-123",
    });
    await call("PATCH", `/users/${created.body.id}`, {
      cookie,
      body: {
        role: "shift_manager",
        isActive: false,
        newPassword: "reset-password-789",
      },
    });

    const rows = await getDb()
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityType, "user"));
    const forUser = rows.filter((r) => r.entityId === String(created.body.id));
    expect(forUser.map((r) => r.action)).toContain("create");
    expect(
      forUser.filter((r) => r.action === "update").map((r) => r.field),
    ).toEqual(expect.arrayContaining(["role", "isActive"]));

    const text = JSON.stringify(rows);
    for (const secret of [
      "start-password-123",
      "reset-password-789",
      TEST_PASSWORD,
      "argon2",
      "passwordHash",
    ]) {
      expect(text).not.toContain(secret);
    }
  });
});
