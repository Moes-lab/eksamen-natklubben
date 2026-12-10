// Security headers on the running stack (docs/security-review.md, A02 finding F3). The pages
// get theirs from next.config.ts, the API under /api from Hono's secureHeaders(). Neither may
// say which framework runs the app.
import { expect, test } from "@playwright/test";

test.describe("sikkerhedsheadere", () => {
  test("siderne sender sikkerhedsheadere og afslører ikke frameworket", async ({ request }) => {
    const response = await request.get("/login");
    expect(response.status()).toBe(200);
    const headers = response.headers();

    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("object-src 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["permissions-policy"]).toContain("geolocation=()");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  });

  test("API'et sender sikkerhedsheadere og afslører ikke frameworket", async ({ request }) => {
    // Without a session the API answers 401 – the error response gets the headers too.
    const response = await request.get("/api/v1/auth/me");
    expect(response.status()).toBe(401);
    const headers = response.headers();

    expect(headers["content-type"]).toContain("application/problem+json");
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(headers["referrer-policy"]).toBe("no-referrer");
  });
});
