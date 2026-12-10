import { inject } from "vitest";

// Runs before each integration test file: points the app at the test database from
// global-setup.ts and sets the variables the app reads.
process.env.DATABASE_URL = inject("databaseUrl");
process.env.COOKIE_SECURE ??= "false";

// The security log (OWASP A09) writes a line per denied request, and the access matrix test
// alone makes hundreds. To keep the test output readable, those lines are dropped here.
// tests/integration/security.test.ts spies on the console itself and still sees them.
const warn = console.warn.bind(console);
console.warn = (...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].includes(" [security] ")) return;
  warn(...args);
};
