import { inject } from "vitest";

// Runs before each integration test file: points the app at the test database from
// global-setup.ts and sets the variables the app reads.
process.env.DATABASE_URL = inject("databaseUrl");
process.env.COOKIE_SECURE ??= "false";
