import "server-only";
import { and, asc, count, eq, sql } from "drizzle-orm";
import { users, type NewUserRow, type UserRow } from "@/server/db/schema";
import type { Role } from "@/server/db/schema/enums";
import { exec, type Tx } from "./tx";

export type User = UserRow;
export type NewUser = Omit<NewUserRow, "id" | "createdAt" | "updatedAt">;
export type UserChanges = Partial<
  Pick<
    UserRow,
    | "displayName"
    | "role"
    | "passwordHash"
    | "isActive"
    | "mustChangePassword"
    | "failedLoginAttempts"
    | "lockedUntil"
    | "lastLoginAt"
  >
>;
export type { Role };

export const userRepository = {
  /** Usernames are stored in lower case; the lookup uses the lower(username) index. */
  async findByUsername(username: string, tx?: Tx): Promise<User | undefined> {
    const [row] = await exec(tx)
      .select()
      .from(users)
      .where(sql`lower(${users.username}) = ${username.toLowerCase()}`)
      .limit(1);
    return row;
  },

  async findById(id: number, tx?: Tx): Promise<User | undefined> {
    const [row] = await exec(tx).select().from(users).where(eq(users.id, id)).limit(1);
    return row;
  },

  /** All users, also inactive ones, ordered by username. */
  async list(tx?: Tx): Promise<User[]> {
    return exec(tx).select().from(users).orderBy(asc(users.username));
  },

  async create(user: NewUser, tx?: Tx): Promise<User> {
    const [row] = await exec(tx).insert(users).values(user).returning();
    return row;
  },

  async update(id: number, changes: UserChanges, tx?: Tx): Promise<User | undefined> {
    const [row] = await exec(tx).update(users).set(changes).where(eq(users.id, id)).returning();
    return row;
  },

  async countAll(tx?: Tx): Promise<number> {
    const [row] = await exec(tx).select({ n: count() }).from(users);
    return row.n;
  },

  async countActiveManagers(tx?: Tx): Promise<number> {
    const [row] = await exec(tx)
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.role, "manager"), eq(users.isActive, true)));
    return row.n;
  },
};
