import "server-only";
import { getDb, type Db } from "@/server/db/client";

/**
 * A transaction handle. Services pass it on to repositories without knowing that it is
 * Drizzle underneath, so services never import drizzle-orm or @/server/db (research R-10).
 */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Something repositories can run queries on: the shared db or a transaction. */
export type Executor = Db | Tx;

/** Runs `fn` in one database transaction. Everything is rolled back if it throws. */
export function runInTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(fn);
}

/** The executor to use: the given transaction or the shared db. */
export function exec(tx?: Tx): Executor {
  return tx ?? getDb();
}
