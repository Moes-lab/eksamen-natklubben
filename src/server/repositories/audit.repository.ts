import "server-only";
import { and, asc, count, desc, eq, or } from "drizzle-orm";
import { auditLog, users, type AuditLogRow, type NewAuditLogRow } from "@/server/db/schema";
import { exec, type Tx } from "./tx";

export type AuditEntry = AuditLogRow;
export type NewAuditEntry = Omit<NewAuditLogRow, "id" | "occurredAt">;
export type AuditEntryWithUser = AuditEntry & {
  user: { id: number; username: string; displayName: string | null } | null;
};

/** One entity in the history, e.g. { entityType: "event", entityId: "12" }. */
export type EntityRef = { entityType: string; entityId: string };

export const auditRepository = {
  async insert(entries: NewAuditEntry | NewAuditEntry[], tx?: Tx): Promise<void> {
    const rows = Array.isArray(entries) ? entries : [entries];
    if (rows.length === 0) return;
    await exec(tx).insert(auditLog).values(rows);
  },

  /**
   * One page of an evening's history (US-06, FR-031): the entries for the date plus the changes
   * that affect the share of fixed costs in its month (YYYY-MM-01), newest first. Entries written
   * in one transaction share the same time, so the id keeps their order.
   */
  async pageForDay(
    date: string,
    month: string,
    page: { limit: number; offset: number },
    tx?: Tx,
  ): Promise<{ rows: AuditEntryWithUser[]; total: number }> {
    const where = or(eq(auditLog.openingDayDate, date), eq(auditLog.affectsMonth, month));
    const [rows, totals] = await Promise.all([
      exec(tx)
        .select({
          entry: auditLog,
          user: { id: users.id, username: users.username, displayName: users.displayName },
        })
        .from(auditLog)
        .leftJoin(users, eq(users.id, auditLog.userId))
        .where(where)
        .orderBy(desc(auditLog.occurredAt), desc(auditLog.id))
        .limit(page.limit)
        .offset(page.offset),
      exec(tx).select({ n: count() }).from(auditLog).where(where),
    ]);
    return { rows: rows.map((r) => ({ ...r.entry, user: r.user })), total: totals[0]?.n ?? 0 };
  },

  /** Every entry for the given entities, oldest first, e.g. to find an event's latest name. */
  async listForEntities(refs: readonly EntityRef[], tx?: Tx): Promise<AuditEntry[]> {
    if (refs.length === 0) return [];
    return exec(tx)
      .select()
      .from(auditLog)
      .where(
        or(...refs.map((r) => and(eq(auditLog.entityType, r.entityType), eq(auditLog.entityId, r.entityId)))),
      )
      .orderBy(asc(auditLog.occurredAt), asc(auditLog.id));
  },
};
