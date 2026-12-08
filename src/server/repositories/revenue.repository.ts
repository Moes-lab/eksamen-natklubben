import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { revenues, users } from "@/server/db/schema";
import type { RevenueSource, RevenueStatus } from "@/server/db/schema/enums";
import { exec, type Tx } from "./tx";

export type { RevenueSource, RevenueStatus };

export type UserRefData = { id: number; username: string; displayName: string | null };

export type RevenueData = {
  id: number;
  source: RevenueSource;
  status: RevenueStatus;
  amountOre: number | null;
  missingReason: string | null;
  updatedBy: UserRefData;
  updatedAt: Date;
};

export type RevenueValues = Pick<RevenueData, "status" | "amountOre" | "missingReason">;

const columns = {
  id: revenues.id,
  source: revenues.source,
  status: revenues.status,
  amountOre: revenues.amountOre,
  missingReason: revenues.missingReason,
  updatedAt: revenues.updatedAt,
  updatedBy: { id: users.id, username: users.username, displayName: users.displayName },
};

function select(tx?: Tx) {
  return exec(tx)
    .select(columns)
    .from(revenues)
    .innerJoin(users, eq(users.id, revenues.updatedBy));
}

export const revenueRepository = {
  /** The registered sources for a day (0–4 rows). */
  async listForDay(openingDayId: number, tx?: Tx): Promise<RevenueData[]> {
    const rows = await select(tx)
      .where(eq(revenues.openingDayId, openingDayId))
      .orderBy(asc(revenues.id));
    return rows as RevenueData[];
  },

  async findBySource(
    openingDayId: number,
    source: RevenueSource,
    tx?: Tx,
  ): Promise<RevenueData | undefined> {
    const [row] = await select(tx)
      .where(and(eq(revenues.openingDayId, openingDayId), eq(revenues.source, source)))
      .limit(1);
    return row as RevenueData | undefined;
  },

  /** One row per source per day: inserts or updates the existing row (FR-007). */
  async upsert(
    openingDayId: number,
    source: RevenueSource,
    values: RevenueValues,
    updatedBy: number,
    tx?: Tx,
  ): Promise<void> {
    await exec(tx)
      .insert(revenues)
      .values({ openingDayId, source, ...values, updatedBy })
      .onConflictDoUpdate({
        target: [revenues.openingDayId, revenues.source],
        set: { ...values, updatedBy, updatedAt: new Date() },
      });
  },
};
