import "server-only";
import path from "node:path";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Db } from "./client";

/**
 * Runs the SQL migrations in drizzle/ (research R-05). The folder is resolved from the
 * working directory: the repo root in dev and tests, /app in the container (Dockerfile).
 */
export async function runMigrations(db: Db): Promise<void> {
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
}
