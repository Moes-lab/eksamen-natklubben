import "server-only";
import { asc, eq, or } from "drizzle-orm";
import { auditLog, users, type AuditLogRow, type NewAuditLogRow } from "@/server/db/schema";
import { exec, type Tx } from "./tx";

export type AuditEntry = AuditLogRow;
export type NewAuditEntry = Omit<NewAuditLogRow, "id" | "occurredAt">;
export type AuditEntryWithUser = AuditEntry & {
  user: { id: number; username: string; displayName: string | null } | null;
};

export const auditRepository = {
  async insert(entries: NewAuditEntry | NewAuditEntry[], tx?: Tx): Promise<void> {
    const rows = Array.isArray(entries) ? entries : [entries];
    if (rows.length === 0) return;
    await exec(tx).insert(auditLog).values(rows);
  },

  /**
   * An evening's history (used by US6): entries for the date plus changes in the same
   * month that affect the share of fixed costs, oldest first.
   */
  async listForDay(date: string, month: string, tx?: Tx): Promise<AuditEntryWithUser[]> {
    const rows = await exec(tx)
      .select({
        entry: auditLog,
        user: { id: users.id, username: users.username, displayName: users.displayName },
      })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.userId))
      .where(
        or(eq(auditLog.openingDayDate, date), eq(auditLog.affectsMonth, month)),
      )
      .orderBy(asc(auditLog.occurredAt), asc(auditLog.id));
    return rows.map((r) => ({ ...r.entry, user: r.user }));
  },
};
