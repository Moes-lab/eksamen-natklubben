import "server-only";
import { bigint, date, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { auditAction } from "./enums";

// data-model.md: audit_log. Append-only: the trigger audit_log_append_only
// (drizzle/0001_audit_trigger.sql) rejects UPDATE and DELETE (FR-030).
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    // null = the system (e.g. the first manager created at startup)
    userId: integer("user_id").references(() => users.id),
    action: auditAction("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    // No FK, because planned opening days can be deleted.
    openingDayDate: date("opening_day_date", { mode: "string" }),
    affectsMonth: date("affects_month", { mode: "string" }),
    field: text("field"),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
  },
  (t) => [
    index("audit_log_opening_day_date_idx").on(t.openingDayDate, t.occurredAt),
    index("audit_log_affects_month_idx").on(t.affectsMonth),
  ],
);

export type AuditLogRow = typeof auditLog.$inferSelect;
export type NewAuditLogRow = typeof auditLog.$inferInsert;
