import "server-only";
import { asc, eq, ilike, inArray, sql } from "drizzle-orm";
import { organizers, type OrganizerRow } from "@/server/db/schema";
import { exec, type Tx } from "./tx";

export type Organizer = OrganizerRow;

/** Escapes % and _ so a search term is matched literally inside ILIKE. */
export function likeContains(term: string): string {
  return `%${term.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

export const organizerRepository = {
  /** Sorted by name; `q` matches part of the name regardless of case. */
  async list(q?: string, tx?: Tx): Promise<Organizer[]> {
    return exec(tx)
      .select()
      .from(organizers)
      .where(q ? ilike(organizers.name, likeContains(q)) : undefined)
      .orderBy(asc(sql`lower(${organizers.name})`));
  },

  async findById(id: number, tx?: Tx): Promise<Organizer | undefined> {
    const [row] = await exec(tx).select().from(organizers).where(eq(organizers.id, id)).limit(1);
    return row;
  },

  async findByIds(ids: number[], tx?: Tx): Promise<Organizer[]> {
    if (ids.length === 0) return [];
    return exec(tx).select().from(organizers).where(inArray(organizers.id, ids));
  },

  async findByName(name: string, tx?: Tx): Promise<Organizer | undefined> {
    const [row] = await exec(tx)
      .select()
      .from(organizers)
      .where(sql`lower(${organizers.name}) = lower(${name})`)
      .limit(1);
    return row;
  },

  async create(name: string, tx?: Tx): Promise<Organizer> {
    const [row] = await exec(tx).insert(organizers).values({ name }).returning();
    return row;
  },

  async update(id: number, changes: { name: string }, tx?: Tx): Promise<Organizer | undefined> {
    const [row] = await exec(tx)
      .update(organizers)
      .set(changes)
      .where(eq(organizers.id, id))
      .returning();
    return row;
  },
};
