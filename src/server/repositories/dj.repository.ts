import "server-only";
import { asc, eq, ilike, inArray, sql } from "drizzle-orm";
import { djs, type DjRow } from "@/server/db/schema";
import type { DjOrigin } from "@/server/db/schema/enums";
import { likeContains } from "./organizer.repository";
import { exec, type Tx } from "./tx";

export type Dj = DjRow;
export type { DjOrigin };

export const djRepository = {
  /** Sorted by name; `q` matches part of the name regardless of case. */
  async list(q?: string, tx?: Tx): Promise<Dj[]> {
    return exec(tx)
      .select()
      .from(djs)
      .where(q ? ilike(djs.name, likeContains(q)) : undefined)
      .orderBy(asc(sql`lower(${djs.name})`));
  },

  async findById(id: number, tx?: Tx): Promise<Dj | undefined> {
    const [row] = await exec(tx).select().from(djs).where(eq(djs.id, id)).limit(1);
    return row;
  },

  async findByIds(ids: readonly number[], tx?: Tx): Promise<Dj[]> {
    if (ids.length === 0) return [];
    return exec(tx).select().from(djs).where(inArray(djs.id, [...ids]));
  },

  async findByName(name: string, tx?: Tx): Promise<Dj | undefined> {
    const [row] = await exec(tx)
      .select()
      .from(djs)
      .where(sql`lower(${djs.name}) = lower(${name})`)
      .limit(1);
    return row;
  },

  async create(dj: { name: string; origin: DjOrigin | null }, tx?: Tx): Promise<Dj> {
    const [row] = await exec(tx).insert(djs).values(dj).returning();
    return row;
  },

  async update(
    id: number,
    changes: { name?: string; origin?: DjOrigin | null },
    tx?: Tx,
  ): Promise<Dj | undefined> {
    const [row] = await exec(tx).update(djs).set(changes).where(eq(djs.id, id)).returning();
    return row;
  },
};
