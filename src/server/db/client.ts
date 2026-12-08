import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

type Connection = { sql: postgres.Sql; db: Db };

// One pool per process. During `next dev` modules are reloaded, so the pool is kept on
// globalThis to avoid opening a new pool on every hot reload.
const globalForDb = globalThis as typeof globalThis & { __natklubDb?: Connection };

function connect(): Connection {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  const sql = postgres(url, {
    max: 10,
    idle_timeout: 30,
    // NOTICE messages (e.g. from migrations) are not interesting in the app logs.
    onnotice: () => {},
  });
  return { sql, db: drizzle(sql, { schema }) };
}

/** The shared Drizzle instance. Created on first use, so builds do not need a database. */
export function getDb(): Db {
  globalForDb.__natklubDb ??= connect();
  return globalForDb.__natklubDb.db;
}

/** Closes the pool. Used by tests and scripts. */
export async function closeDb(): Promise<void> {
  const connection = globalForDb.__natklubDb;
  globalForDb.__natklubDb = undefined;
  await connection?.sql.end({ timeout: 5 });
}
