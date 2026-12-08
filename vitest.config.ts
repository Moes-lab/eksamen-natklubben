import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// tests/support/global-setup.ts starts PostgreSQL in Testcontainers (task T023).
// Until it exists, the integration project runs without it.
const globalSetupFile = "./tests/support/global-setup.ts";
const globalSetup = existsSync(r(globalSetupFile)) ? [globalSetupFile] : [];

export default defineConfig({
  resolve: {
    alias: {
      "@": r("./src"),
      // server-only only works inside Next.js' server runtime (research R-10).
      "server-only": r("./tests/support/empty.ts"),
    },
  },
  test: {
    passWithNoTests: true,
    reporters: ["default", "junit"],
    outputFile: { junit: "test-results/vitest.xml" },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts", "tests/contract/**/*.test.ts"],
          environment: "node",
          globalSetup,
          // One PostgreSQL container is shared, so files run one at a time.
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
