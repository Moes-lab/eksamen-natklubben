import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "@/app/api/[[...route]]/_hono";
import { logSecurityEvent } from "@/server/services/security-log";
import { call, createUser, loginAs, resetDb } from "../support/api";

// Fixes from the OWASP Top 10:2025 review (T149, docs/security-review.md). Each fix has a
// test, so a finding cannot come back unnoticed.

beforeEach(resetDb);
afterEach(() => {
  vi.restoreAllMocks();
});

/** Captures everything written to the console while a test runs. */
function captureLogs(): string[] {
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
  }
  return lines;
}

const WRONG_PASSWORD = "wrong-password-123";

describe("Swagger UI loads pinned files with Subresource Integrity (A03 and A08)", () => {
  it("pins the version and checks the script and the stylesheet with an integrity hash", async () => {
    const { cookie } = await loginAs("booker");
    const res = await call("GET", "/docs", { cookie });
    expect(res.status).toBe(200);

    const html = String(res.body);
    const script = html.match(/<script[^>]*swagger-ui-bundle\.js[^>]*>/)?.[0] ?? "";
    const stylesheet = html.match(/<link[^>]*swagger-ui\.css[^>]*>/)?.[0] ?? "";
    for (const tag of [script, stylesheet]) {
      expect(tag).toMatch(/swagger-ui-dist@\d+\.\d+\.\d+\//);
      expect(tag).toMatch(/integrity="sha384-[A-Za-z0-9+/]{64}"/);
      expect(tag).toMatch(/crossorigin="anonymous"/);
    }
    // No file from the CDN without a fixed version.
    expect(html).not.toMatch(/swagger-ui-dist\//);
  });
});

describe("the CSRF check knows the app's public origin (A01, found in T152)", () => {
  // In the container the server's own URL is http://0.0.0.0:3000, whatever port or host name the
  // users reach it on. A body-less POST (close an evening, log out) from a client that sends no
  // Sec-Fetch-Site must still pass when its Origin is the address the request was sent to.
  const SERVER_URL = "http://0.0.0.0:3000/api/v1/auth/logout";

  it("accepts a body-less POST whose Origin matches the Host header", async () => {
    const { cookie } = await loginAs("manager");
    const res = await app.request(SERVER_URL, {
      method: "POST",
      headers: { Cookie: cookie, Host: "localhost:3200", Origin: "http://localhost:3200" },
    });
    expect(res.status).toBe(204);
  });

  it("accepts the public origin behind a reverse proxy (X-Forwarded-Host)", async () => {
    const { cookie } = await loginAs("manager");
    const res = await app.request(SERVER_URL, {
      method: "POST",
      headers: { Cookie: cookie, Host: "app:3000", "X-Forwarded-Host": "natklub.example", Origin: "https://natklub.example" },
    });
    expect(res.status).toBe(204);
  });

  it("refuses a body-less POST from another site, also when the Host header is the app's", async () => {
    const { cookie } = await loginAs("manager");
    for (const origin of ["https://evil.example", "http://localhost:3200.evil.example", "null"]) {
      const res = await app.request(SERVER_URL, {
        method: "POST",
        headers: { Cookie: cookie, Host: "localhost:3200", Origin: origin },
      });
      expect(res.status, origin).toBe(403);
    }
  });

  it("refuses a body-less POST without Origin and without Sec-Fetch-Site", async () => {
    const { cookie } = await loginAs("manager");
    const res = await app.request(SERVER_URL, { method: "POST", headers: { Cookie: cookie, Host: "localhost:3200" } });
    expect(res.status).toBe(403);
  });

  it("accepts a browser's Sec-Fetch-Site: same-origin", async () => {
    const { cookie } = await loginAs("manager");
    const res = await app.request(SERVER_URL, {
      method: "POST",
      headers: { Cookie: cookie, Host: "localhost:3200", "Sec-Fetch-Site": "same-origin" },
    });
    expect(res.status).toBe(204);
  });
});

describe("security events are logged without secrets (A09)", () => {
  it("logs a successful login with the username", async () => {
    const { username, password } = await createUser("manager");
    const logs = captureLogs();
    expect((await call("POST", "/auth/login", { body: { username, password } })).status).toBe(200);

    expect(logs).toContainEqual(expect.stringMatching(new RegExp(`\\[security\\] login ok: user ${username}$`)));
    expect(logs.join("\n")).not.toContain(password);
  });

  it("logs a failed login with the username and the attempt – never the password", async () => {
    const { username } = await createUser("manager");
    const logs = captureLogs();
    await call("POST", "/auth/login", { body: { username, password: WRONG_PASSWORD } });
    await call("POST", "/auth/login", { body: { username, password: WRONG_PASSWORD } });

    expect(logs).toContainEqual(
      expect.stringMatching(new RegExp(`\\[security\\] login failed: user ${username} \\(attempt 1/5\\)$`)),
    );
    expect(logs).toContainEqual(
      expect.stringMatching(new RegExp(`\\[security\\] login failed: user ${username} \\(attempt 2/5\\)$`)),
    );
    expect(logs.join("\n")).not.toContain(WRONG_PASSWORD);
  });

  it("logs a failed login for an unknown user without the name that was typed", async () => {
    const logs = captureLogs();
    // A password typed into the username field must not end up in the log.
    await call("POST", "/auth/login", { body: { username: "typed-by-mistake-secret", password: WRONG_PASSWORD } });

    expect(logs).toContainEqual(expect.stringMatching(/\[security\] login failed: unknown or inactive user$/));
    expect(logs.join("\n")).not.toContain("typed-by-mistake-secret");
    expect(logs.join("\n")).not.toContain(WRONG_PASSWORD);
  });

  it("logs when an account is locked and when a locked account is tried", async () => {
    const { username, password } = await createUser("manager");
    const logs = captureLogs();
    for (let i = 0; i < 5; i++) await call("POST", "/auth/login", { body: { username, password: WRONG_PASSWORD } });
    expect((await call("POST", "/auth/login", { body: { username, password } })).status).toBe(429);

    expect(logs).toContainEqual(
      expect.stringMatching(new RegExp(`\\[security\\] account ${username} locked for 15 minutes after 5 failed logins$`)),
    );
    expect(logs).toContainEqual(expect.stringMatching(new RegExp(`\\[security\\] login refused: account ${username} is locked$`)));
    expect(logs.join("\n")).not.toContain(password);
  });

  it("logs access denied (403) with the user, the role, the method and the path", async () => {
    const { cookie, user } = await loginAs("booker");
    const logs = captureLogs();
    expect((await call("GET", "/users", { cookie })).status).toBe(403);

    expect(logs).toContainEqual(
      expect.stringMatching(new RegExp(`\\[security\\] access denied: user ${user.username} \\(booker\\) GET /api/v1/users$`)),
    );
  });

  it("logs a changing request refused by the CSRF check (wrong Origin)", async () => {
    const { cookie } = await loginAs("manager");
    const logs = captureLogs();
    // A form-like request from another site: the kind the CSRF check exists for.
    const res = await app.request("http://localhost/api/v1/organizers", {
      method: "POST",
      headers: { Cookie: cookie, Origin: "https://evil.example", "Content-Type": "text/plain" },
      body: JSON.stringify({ name: "Crew X" }),
    });
    expect(res.status).toBe(403);

    expect(logs).toContainEqual(expect.stringMatching(/\[security\] request refused \(wrong origin\): POST \/api\/v1\/organizers$/));
  });

  it("writes control characters as ? so a log line cannot be forged", () => {
    const logs = captureLogs();
    logSecurityEvent("access denied: user booker-1 (booker) GET /api/v1/x\n[security] login ok: user manager");

    expect(logs).toHaveLength(1);
    expect(logs[0]).not.toContain("\n");
    expect(logs[0]).toMatch(/GET \/api\/v1\/x\?\[security\] login ok: user manager$/);
  });
});
