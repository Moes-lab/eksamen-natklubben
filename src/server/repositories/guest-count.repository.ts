import "server-only";
import { eq } from "drizzle-orm";
import { guestCounts, users } from "@/server/db/schema";
import { exec, type Tx } from "./tx";
import type { UserRefData } from "./revenue.repository";

export type GuestCountValues = {
  paying: number | null;
  guestList: number | null;
  regularPlusOne: number | null;
  companions: number | null;
};

export type GuestCountData = GuestCountValues & {
  updatedBy: UserRefData;
  updatedAt: Date;
};

export const guestCountRepository = {
  async find(openingDayId: number, tx?: Tx): Promise<GuestCountData | undefined> {
    const [row] = await exec(tx)
      .select({
        paying: guestCounts.paying,
        guestList: guestCounts.guestList,
        regularPlusOne: guestCounts.regularPlusOne,
        companions: guestCounts.companions,
        updatedAt: guestCounts.updatedAt,
        updatedBy: { id: users.id, username: users.username, displayName: users.displayName },
      })
      .from(guestCounts)
      .innerJoin(users, eq(users.id, guestCounts.updatedBy))
      .where(eq(guestCounts.openingDayId, openingDayId))
      .limit(1);
    return row;
  },

  /** One row per day: inserts or updates the existing row. */
  async upsert(
    openingDayId: number,
    values: GuestCountValues,
    updatedBy: number,
    tx?: Tx,
  ): Promise<void> {
    await exec(tx)
      .insert(guestCounts)
      .values({ openingDayId, ...values, updatedBy })
      .onConflictDoUpdate({
        target: guestCounts.openingDayId,
        set: { ...values, updatedBy, updatedAt: new Date() },
      });
  },
};
