import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { sessions, users, type SessionRow } from "@/server/db/schema";
import { exec, type Tx } from "./tx";
import type { User } from "./user.repository";

export type Session = SessionRow;

export const sessionRepository = {
  async create(session: Omit<SessionRow, "createdAt">, tx?: Tx): Promise<Session> {
    const [row] = await exec(tx).insert(sessions).values(session).returning();
    return row;
  },

  /** The session and its user, or undefined. Expiry is checked by the auth service. */
  async findWithUser(
    id: string,
    tx?: Tx,
  ): Promise<{ session: Session; user: User } | undefined> {
    const [row] = await exec(tx)
      .select({ session: sessions, user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.id, id))
      .limit(1);
    return row;
  },

  async renew(id: string, expiresAt: Date, tx?: Tx): Promise<void> {
    await exec(tx).update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
  },

  async delete(id: string, tx?: Tx): Promise<void> {
    await exec(tx).delete(sessions).where(eq(sessions.id, id));
  },

  async deleteAllForUser(userId: number, tx?: Tx): Promise<void> {
    await exec(tx).delete(sessions).where(eq(sessions.userId, userId));
  },

  /** Deletes all the user's sessions except one (the session that changed the password). */
  async deleteOthersForUser(userId: number, keepId: string, tx?: Tx): Promise<void> {
    await exec(tx)
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.id, keepId)));
  },
};
