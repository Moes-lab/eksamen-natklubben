import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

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
          // Starts PostgreSQL in Testcontainers once for all files (task T023).
          globalSetup: ["./tests/support/global-setup.ts"],
          setupFiles: ["./tests/support/setup-env.ts"],
          // One PostgreSQL container is shared, so files run one at a time.
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
