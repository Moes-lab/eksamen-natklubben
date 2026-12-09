import "server-only";
import { monthOf } from "@/lib/driftsdato";
import { auditRepository, type AuditEntryWithUser, type EntityRef } from "@/server/repositories/audit.repository";
import { djRepository } from "@/server/repositories/dj.repository";
import { expenseCategoryRepository } from "@/server/repositories/expense-category.repository";
import { openingDayRepository } from "@/server/repositories/opening-day.repository";
import { organizerRepository } from "@/server/repositories/organizer.repository";
import type { SessionUser } from "./auth.service";
import { ForbiddenError, NotFoundError } from "./errors";
import {
  IDENTITY_ENTITY_TYPES,
  describeEntry,
  identitiesFrom,
  identityKey,
  referencedIds,
  type EntryText,
  type HistoryAction,
  type HistoryNames,
} from "./history-format";

// An evening's history (US-06, FR-030, FR-031): who registered and corrected what and when,
// newest first, with the changes in the same month that affect the share of fixed costs. Only
// the manager reads it.

/** HistoryEntry in contracts/openapi.yaml: the raw values and the same entry in words. */
export type HistoryEntryView = EntryText & {
  id: number;
  occurredAt: Date;
  /** null = the system */
  user: AuditEntryWithUser["user"];
  action: HistoryAction;
  entityType: string;
  entityId: string;
  openingDayDate: string | null;
  /** YYYY-MM when the change affects the month's share of fixed costs (FR-037) */
  affectsMonth: string | null;
  field: string | null;
  oldValue: unknown;
  newValue: unknown;
};

export type HistoryPage = {
  items: HistoryEntryView[];
  total: number;
  limit: number;
  offset: number;
};

const IDENTITY_TYPES: ReadonlySet<string> = new Set(IDENTITY_ENTITY_TYPES);

/** The entities on the page whose subject depends on what they are called now. */
function identityRefs(rows: readonly AuditEntryWithUser[]): EntityRef[] {
  const refs = new Map<string, EntityRef>();
  for (const row of rows) {
    if (!IDENTITY_TYPES.has(row.entityType)) continue;
    refs.set(identityKey(row.entityType, row.entityId), { entityType: row.entityType, entityId: row.entityId });
  }
  return [...refs.values()];
}

export const historyService = {
  async getHistory(
    user: SessionUser,
    date: string,
    page: { limit: number; offset: number },
  ): Promise<HistoryPage> {
    if (user.role !== "manager") throw new ForbiddenError();
    if (!(await openingDayRepository.findRowByDate(date))) throw new NotFoundError("Åbningsdagen findes ikke.");

    const { rows, total } = await auditRepository.pageForDay(date, monthOf(date), page);

    // A correction only names its field, so the source, name or category comes from all the
    // entity's entries, also those on other pages or for other dates.
    const ids = referencedIds(rows);
    const [entityEntries, categories, organizers, djs] = await Promise.all([
      auditRepository.listForEntities(identityRefs(rows)),
      expenseCategoryRepository.list({ includeHidden: true }),
      ids.organizers.length > 0 ? organizerRepository.findByIds(ids.organizers) : [],
      ids.djs.length > 0 ? djRepository.findByIds(ids.djs) : [],
    ]);
    const identities = identitiesFrom(entityEntries);
    const names: HistoryNames = {
      categories: new Map(categories.map((c) => [c.id, c.name])),
      organizers: new Map(organizers.map((o) => [o.id, o.name])),
      djs: new Map(djs.map((d) => [d.id, d.name])),
    };

    return {
      items: rows.map((row) => ({
        id: row.id,
        occurredAt: row.occurredAt,
        user: row.user,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        openingDayDate: row.openingDayDate,
        affectsMonth: row.affectsMonth ? row.affectsMonth.slice(0, 7) : null,
        field: row.field,
        oldValue: row.oldValue,
        newValue: row.newValue,
        ...describeEntry(row, identities.get(identityKey(row.entityType, row.entityId)), names),
      })),
      total,
      limit: page.limit,
      offset: page.offset,
    };
  },
};
