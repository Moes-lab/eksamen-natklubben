import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import type { TestProject } from "vitest/node";
import { closeDb, getDb } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { seed } from "@/server/db/seed";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

let container: StartedPostgreSqlContainer | undefined;

// Starts one PostgreSQL 17 for the integration and contract tests (research R-15),
// runs the migrations and the seed and hands DATABASE_URL to the test files.
export async function setup(project: TestProject) {
  container = await new PostgreSqlContainer("postgres:17-alpine")
    .withDatabase("natklub_test")
    .withUsername("test")
    .withPassword("test")
    .start();

  const url = container.getConnectionUri();
  process.env.DATABASE_URL = url;
  await runMigrations(getDb());
  await seed(getDb());
  await closeDb();

  project.provide("databaseUrl", url);
}

export async function teardown() {
  await container?.stop();
}
