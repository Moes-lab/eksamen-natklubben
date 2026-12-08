import "server-only";
import { eq } from "drizzle-orm";
import { cashCounts, users } from "@/server/db/schema";
import { exec, type Tx } from "./tx";
import type { UserRefData } from "./revenue.repository";

export type CashCountValues = {
  differenceOre: number | null;
  floatStartOre: number | null;
  cashTotalOre: number | null;
};

export type CashCountData = CashCountValues & {
  updatedBy: UserRefData;
  updatedAt: Date;
};

export const cashCountRepository = {
  async find(openingDayId: number, tx?: Tx): Promise<CashCountData | undefined> {
    const [row] = await exec(tx)
      .select({
        differenceOre: cashCounts.differenceOre,
        floatStartOre: cashCounts.floatStartOre,
        cashTotalOre: cashCounts.cashTotalOre,
        updatedAt: cashCounts.updatedAt,
        updatedBy: { id: users.id, username: users.username, displayName: users.displayName },
      })
      .from(cashCounts)
      .innerJoin(users, eq(users.id, cashCounts.updatedBy))
      .where(eq(cashCounts.openingDayId, openingDayId))
      .limit(1);
    return row;
  },

  /** One row per day: inserts or updates the existing row. */
  async upsert(
    openingDayId: number,
    values: CashCountValues,
    updatedBy: number,
    tx?: Tx,
  ): Promise<void> {
    await exec(tx)
      .insert(cashCounts)
      .values({ openingDayId, ...values, updatedBy })
      .onConflictDoUpdate({
        target: cashCounts.openingDayId,
        set: { ...values, updatedBy, updatedAt: new Date() },
      });
  },
};
