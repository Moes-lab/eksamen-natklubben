import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { authService, SESSION_IDLE_MS } from "@/server/services/auth.service";
import { userRepository } from "@/server/repositories/user.repository";
import { call, createUser, getDb, loginAs, loginWith, resetDb, sessions, users } from "../support/api";

beforeEach(resetDb);

describe("login", () => {
  it("sets the session cookie as HttpOnly, SameSite=Lax, Path=/ and not Secure", async () => {
    const { username, password } = await createUser("manager");
    const res = await call("POST", "/auth/login", { body: { username, password } });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ username, role: "manager" });
    const cookie = res.setCookie!;
    expect(cookie).toMatch(/^session=[^;]+/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/Secure/i);
  });

  it("adds Secure only when COOKIE_SECURE=true", async () => {
    const { username, password } = await createUser("booker");
    const original = process.env.COOKIE_SECURE;
    process.env.COOKIE_SECURE = "true";
    try {
      const res = await call("POST", "/auth/login", { body: { username, password } });
      expect(res.setCookie).toMatch(/Secure/i);
    } finally {
      process.env.COOKIE_SECURE = original;
    }
  });

  it("gives the same 401 text for unknown user and wrong password", async () => {
    const { username } = await createUser("manager");
    const wrongPassword = await call("POST", "/auth/login", {
      body: { username, password: "wrong-password-123" },
    });
    const unknownUser = await call("POST", "/auth/login", {
      body: { username: "nobody-here", password: "wrong-password-123" },
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.headers.get("content-type")).toContain("application/problem+json");
    expect(unknownUser.body.title).toBe(wrongPassword.body.title);
  });

  it("locks the account after 5 failed attempts (429 with Retry-After)", async () => {
    const { username, password } = await createUser("manager");
    for (let i = 0; i < 5; i++) {
      const res = await call("POST", "/auth/login", { body: { username, password: "wrong-password-123" } });
      expect(res.status).toBe(401);
    }
    const locked = await call("POST", "/auth/login", { body: { username, password } });
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("getCurrentUser", () => {
  it("gives 401 without a cookie", async () => {
    const res = await call("GET", "/auth/me");
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("returns the logged-in user", async () => {
    const { cookie, user } = await loginAs("shift_manager");
    const res = await call("GET", "/auth/me", { cookie });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: user.id, role: "shift_manager" });
    expect(res.body).not.toHaveProperty("passwordHash");
  });
});

describe("logout", () => {
  it("deletes the session, so the cookie no longer works", async () => {
    const { cookie } = await loginAs("manager");
    expect((await call("GET", "/auth/me", { cookie })).status).toBe(200);

    const out = await call("POST", "/auth/logout", { cookie });
    expect(out.status).toBe(204);
    expect(await getDb().select().from(sessions)).toHaveLength(0);
    expect((await call("GET", "/auth/me", { cookie })).status).toBe(401);
  });
});

describe("session expiry", () => {
  it("expires after 12 hours of inactivity", async () => {
    const { cookie } = await loginAs("manager");
    await getDb().update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });

    expect((await call("GET", "/auth/me", { cookie })).status).toBe(401);
    expect(await getDb().select().from(sessions)).toHaveLength(0);
  });

  it("is renewed on use", async () => {
    const { cookie } = await loginAs("manager");
    // Close to expiry, but still valid
    const soon = new Date(Date.now() + 60_000);
    await getDb().update(sessions).set({ expiresAt: soon });

    expect((await call("GET", "/auth/me", { cookie })).status).toBe(200);
    const [row] = await getDb().select().from(sessions);
    const expected = Date.now() + SESSION_IDLE_MS;
    expect(Math.abs(row.expiresAt.getTime() - expected)).toBeLessThan(60_000);
  });
});

describe("documentation endpoints", () => {
  it.each(["/openapi.json", "/docs"])("%s requires login", async (path) => {
    expect((await call("GET", path)).status).toBe(401);
    const { cookie } = await loginAs("booker");
    expect((await call("GET", path, { cookie })).status).toBe(200);
  });
});

describe("first manager", () => {
  it("is created from the environment variables and must change password", async () => {
    await getDb().delete(users);
    expect(await userRepository.countAll()).toBe(0);

    const created = await authService.ensureInitialManager({
      INITIAL_MANAGER_USERNAME: "Chef.Navn",
      INITIAL_MANAGER_PASSWORD: "start-password-123",
    } as unknown as NodeJS.ProcessEnv);
    expect(created).toBe(true);

    const [manager] = await getDb().select().from(users).where(eq(users.username, "chef.navn"));
    expect(manager).toMatchObject({ role: "manager", mustChangePassword: true, isActive: true });

    const cookie = await loginWith("chef.navn", "start-password-123");
    const me = await call("GET", "/auth/me", { cookie });
    expect(me.body.mustChangePassword).toBe(true);
  });

  it("does nothing when users already exist", async () => {
    await createUser("manager");
    const created = await authService.ensureInitialManager({
      INITIAL_MANAGER_USERNAME: "another-manager",
      INITIAL_MANAGER_PASSWORD: "start-password-123",
    } as unknown as NodeJS.ProcessEnv);
    expect(created).toBe(false);
    expect(await userRepository.countAll()).toBe(1);
  });

  it("rejects a password that is too short", async () => {
    await getDb().delete(users);
    await expect(
      authService.ensureInitialManager({
        INITIAL_MANAGER_USERNAME: "chef",
        INITIAL_MANAGER_PASSWORD: "short",
      } as unknown as NodeJS.ProcessEnv),
    ).rejects.toThrow(/INITIAL_MANAGER_PASSWORD/);
  });
});
