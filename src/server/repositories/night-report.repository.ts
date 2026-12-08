import "server-only";
import { eq } from "drizzle-orm";
import { nightReports, users } from "@/server/db/schema";
import { exec, type Tx } from "./tx";
import type { UserRefData } from "./revenue.repository";

export type NightReportValues = {
  moodScore: number | null;
  moodComment: string | null;
  narrative: string | null;
  problems: string | null;
  damages: string | null;
  followUpNotes: string | null;
};

export type NightReportData = NightReportValues & {
  updatedBy: UserRefData;
  updatedAt: Date;
};

export const nightReportRepository = {
  async find(openingDayId: number, tx?: Tx): Promise<NightReportData | undefined> {
    const [row] = await exec(tx)
      .select({
        moodScore: nightReports.moodScore,
        moodComment: nightReports.moodComment,
        narrative: nightReports.narrative,
        problems: nightReports.problems,
        damages: nightReports.damages,
        followUpNotes: nightReports.followUpNotes,
        updatedAt: nightReports.updatedAt,
        updatedBy: { id: users.id, username: users.username, displayName: users.displayName },
      })
      .from(nightReports)
      .innerJoin(users, eq(users.id, nightReports.updatedBy))
      .where(eq(nightReports.openingDayId, openingDayId))
      .limit(1);
    return row;
  },

  /** One row per day: inserts or updates the existing row. */
  async upsert(
    openingDayId: number,
    values: NightReportValues,
    updatedBy: number,
    tx?: Tx,
  ): Promise<void> {
    await exec(tx)
      .insert(nightReports)
      .values({ openingDayId, ...values, updatedBy })
      .onConflictDoUpdate({
        target: nightReports.openingDayId,
        set: { ...values, updatedBy, updatedAt: new Date() },
      });
  },
};
