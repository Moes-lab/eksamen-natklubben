import "server-only";
import { monthOf } from "@/lib/driftsdato";
import { auditRepository, type NewAuditEntry } from "@/server/repositories/audit.repository";
import type { Tx } from "@/server/repositories/tx";

// Builds and writes history entries (FR-030, FR-031, NF-03, research R-14). Services call
// these in the same transaction as the change itself.

/** Fields that must never end up in the history. */
const SECRET_FIELDS = new Set(["passwordHash", "password", "newPassword", "token", "sessionId"]);

type Values = Record<string, unknown>;

export type AuditContext = {
  /** null = the system (e.g. the first manager at startup) */
  userId: number | null;
  entityType: string;
  entityId: string | number;
  /** The evening the change belongs to, if any */
  openingDayDate?: string | null;
  /** Set when the change affects the share of fixed costs for a month (YYYY-MM-01) */
  affectsMonth?: string | null;
};

function withoutSecrets(values: Values): Values {
  return Object.fromEntries(Object.entries(values).filter(([k]) => !SECRET_FIELDS.has(k)));
}

/** JSON-safe copy: dates become ISO strings, undefined becomes null. */
function jsonValue(value: unknown): unknown {
  if (value === undefined) return null;
  return JSON.parse(JSON.stringify(value));
}

function base(ctx: AuditContext): Omit<NewAuditEntry, "action"> {
  return {
    userId: ctx.userId,
    entityType: ctx.entityType,
    entityId: String(ctx.entityId),
    openingDayDate: ctx.openingDayDate ?? null,
    affectsMonth: ctx.affectsMonth ?? null,
  };
}

function isEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(jsonValue(a)) === JSON.stringify(jsonValue(b));
}

export const auditService = {
  /** One entry with the new value. */
  entriesForCreate(ctx: AuditContext, newValues: Values): NewAuditEntry[] {
    return [{ ...base(ctx), action: "create", newValue: jsonValue(withoutSecrets(newValues)) }];
  },

  /** One entry per changed field with old and new value. Unchanged fields are skipped. */
  entriesForUpdate(ctx: AuditContext, oldValues: Values, newValues: Values): NewAuditEntry[] {
    return Object.keys(newValues)
      .filter((field) => !SECRET_FIELDS.has(field))
      .filter((field) => !isEqual(oldValues[field], newValues[field]))
      .map((field) => ({
        ...base(ctx),
        action: "update" as const,
        field,
        oldValue: jsonValue(oldValues[field]),
        newValue: jsonValue(newValues[field]),
      }));
  },

  /** One entry with the old value. */
  entriesForDelete(ctx: AuditContext, oldValues: Values): NewAuditEntry[] {
    return [{ ...base(ctx), action: "delete", oldValue: jsonValue(withoutSecrets(oldValues)) }];
  },

  /** Closing an evening. */
  entriesForClose(ctx: AuditContext): NewAuditEntry[] {
    return [{ ...base(ctx), action: "close", newValue: { status: "closed" } }];
  },

  async create(ctx: AuditContext, newValues: Values, tx?: Tx): Promise<void> {
    await auditRepository.insert(this.entriesForCreate(ctx, newValues), tx);
  },

  async update(ctx: AuditContext, oldValues: Values, newValues: Values, tx?: Tx): Promise<void> {
    await auditRepository.insert(this.entriesForUpdate(ctx, oldValues, newValues), tx);
  },

  async delete(ctx: AuditContext, oldValues: Values, tx?: Tx): Promise<void> {
    await auditRepository.insert(this.entriesForDelete(ctx, oldValues), tx);
  },

  async close(ctx: AuditContext, tx?: Tx): Promise<void> {
    await auditRepository.insert(this.entriesForClose(ctx), tx);
  },

  /** The month an opening day belongs to, for affects_month. */
  monthOf,
};
