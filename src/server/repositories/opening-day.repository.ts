import "server-only";
import { and, asc, count, desc, eq, exists, gte, ilike, inArray, isNull, lte, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import {
  cashCounts,
  eventDjs,
  events,
  expenses,
  guestCounts,
  nightReports,
  openingDays,
  revenues,
  type EventRow,
  type NewOpeningDayRow,
  type OpeningDayRow,
} from "@/server/db/schema";
import type {
  DjOrigin,
  EventType,
  OpeningDayStatus,
  RevenueSource,
  RevenueStatus,
  SpecialCondition,
} from "@/server/db/schema/enums";
import { likeContains } from "./organizer.repository";
import { exec, type Tx } from "./tx";

export type { EventType, OpeningDayStatus, SpecialCondition };

export type UserRefData = { id: number; username: string; displayName: string | null };

export type EventData = {
  id: number;
  openingDayId: number;
  name: string;
  type: EventType;
  genre: string | null;
  position: number;
  organizer: { id: number; name: string } | null;
  djs: { id: number; name: string; origin: DjOrigin | null }[];
};

/** An opening day with events, lineup and the registration data used for the summary. */
export type OpeningDayDetails = OpeningDayRow & {
  events: EventData[];
  revenues: {
    source: RevenueSource;
    status: RevenueStatus;
    amountOre: number | null;
    missingReason: string | null;
  }[];
  guestCounts: {
    paying: number | null;
    guestList: number | null;
    regularPlusOne: number | null;
    companions: number | null;
  } | null;
  cashCount: {
    differenceOre: number | null;
    floatStartOre: number | null;
    cashTotalOre: number | null;
  } | null;
  nightReport: { moodScore: number | null; narrative: string | null } | null;
  createdByUser: UserRefData;
  closedByUser: UserRefData | null;
};

/** Filters for lists of opening days (US-21, FR-023, FR-028). */
export type OpeningDayFilter = {
  from?: string;
  to?: string;
  status?: OpeningDayStatus;
  /** Upper bound from the role's scope (shift manager: driftsdato) */
  maxDate?: string;
  /** At least one event with this organizer */
  organizerId?: number;
  /** At least one event with this DJ in the lineup */
  djId?: number;
  /** At least one event of this type */
  eventType?: EventType;
  /** At least one event whose name contains this, regardless of case */
  q?: string;
  /** ISO weekday, 1 = Monday … 7 = Sunday */
  weekday?: number;
  /** Leave out days with a special condition */
  excludeSpecial?: boolean;
};

export type OpeningDaySearch = OpeningDayFilter & { limit: number; offset: number };

export type NewOpeningDay = Omit<
  NewOpeningDayRow,
  "id" | "createdAt" | "updatedAt" | "status" | "closedAt" | "closedBy"
>;
export type OpeningDayChanges = Partial<
  Pick<OpeningDayRow, "ageLimit" | "entrancePriceOre" | "specialCondition" | "specialConditionNote">
>;
export type NewEvent = {
  name: string;
  type?: EventType;
  genre?: string | null;
  organizerId?: number | null;
  position?: number;
};
export type EventChanges = Partial<NewEvent>;

/**
 * A row lock until the transaction ends: "update" when the caller changes the day itself
 * (closing it, or its fields), "share" when the caller changes something that belongs to the
 * day and needs the day to stay as it is meanwhile (e.g. not be closed), "delete" when the
 * caller deletes the day.
 */
export type RowLock = "update" | "share" | "delete";

// "no key update" still lets new rows refer to the day; "update" (FOR UPDATE) does not, so a
// registration that starts while the day is being deleted waits, and then finds no day.
const LOCK_STRENGTH = { update: "no key update", share: "share", delete: "update" } as const;

/** What can be registered on a day. A day with any of it cannot be deleted (data-model.md). */
export type DayRegistration = "revenues" | "guest_counts" | "cash_count" | "night_report" | "expenses";

const REGISTRATIONS: readonly DayRegistration[] = [
  "revenues",
  "guest_counts",
  "cash_count",
  "night_report",
  "expenses",
];

/**
 * true when `table` has a row that refers to the day `id`. The id is a parameter rather than a
 * reference to the outer query: in a select from one table Drizzle writes the columns of a
 * selected `sql` without the table name, so `opening_days.id` would bind to `table`'s own id.
 */
function registeredOn(table: PgTable, openingDayId: AnyPgColumn, id: number) {
  return sql<boolean>`exists (select 1 from ${table} where ${openingDayId} = ${id})`;
}

const T = true as const;
const userRef = { columns: { id: T, username: T, displayName: T } };

// One relational query: Drizzle builds a single SQL statement with the nested data.
const withDetails = {
  events: {
    orderBy: [asc(events.position), asc(events.id)],
    with: {
      organizer: { columns: { id: T, name: T } },
      lineup: {
        orderBy: [asc(eventDjs.position)],
        with: { dj: { columns: { id: T, name: T, origin: T } } },
      },
    },
  },
  revenues: { columns: { source: T, status: T, amountOre: T, missingReason: T } },
  guestCounts: {
    columns: { paying: T, guestList: T, regularPlusOne: T, companions: T },
  },
  cashCount: { columns: { differenceOre: T, floatStartOre: T, cashTotalOre: T } },
  nightReport: { columns: { moodScore: T, narrative: T } },
  createdByUser: userRef,
  closedByUser: userRef,
};

type RawEvent = EventRow & {
  organizer: { id: number; name: string } | null;
  lineup: { dj: { id: number; name: string; origin: DjOrigin | null } }[];
};

function toEventData(e: RawEvent): EventData {
  return {
    id: e.id,
    openingDayId: e.openingDayId,
    name: e.name,
    type: e.type,
    genre: e.genre,
    position: e.position,
    organizer: e.organizer,
    djs: e.lineup.map((l) => l.dj),
  };
}

function toDetails(row: Omit<OpeningDayDetails, "events"> & { events: RawEvent[] }): OpeningDayDetails {
  return { ...row, events: row.events.map(toEventData) };
}

/** Days with at least one event that matches all the event filters. */
function eventMatches(filter: OpeningDayFilter, tx?: Tx): SQL | undefined {
  const conditions: SQL[] = [];
  if (filter.eventType) conditions.push(eq(events.type, filter.eventType));
  if (filter.organizerId) conditions.push(eq(events.organizerId, filter.organizerId));
  if (filter.q) conditions.push(ilike(events.name, likeContains(filter.q)));
  if (conditions.length === 0) return undefined;
  return exists(
    exec(tx)
      .select({ one: sql`1` })
      .from(events)
      .where(and(eq(events.openingDayId, openingDays.id), ...conditions)),
  );
}

/** Days where the DJ is in the lineup of at least one event. */
function djMatches(djId: number, tx?: Tx): SQL {
  return exists(
    exec(tx)
      .select({ one: sql`1` })
      .from(eventDjs)
      .innerJoin(events, eq(events.id, eventDjs.eventId))
      .where(and(eq(events.openingDayId, openingDays.id), eq(eventDjs.djId, djId))),
  );
}

function searchWhere(filter: OpeningDayFilter, tx?: Tx): SQL | undefined {
  const conditions: SQL[] = [];
  if (filter.from) conditions.push(gte(openingDays.date, filter.from));
  if (filter.to) conditions.push(lte(openingDays.date, filter.to));
  if (filter.maxDate) conditions.push(lte(openingDays.date, filter.maxDate));
  if (filter.status) conditions.push(eq(openingDays.status, filter.status));
  if (filter.weekday) conditions.push(sql`extract(isodow from ${openingDays.date}) = ${filter.weekday}`);
  if (filter.excludeSpecial) conditions.push(isNull(openingDays.specialCondition));
  const byEvent = eventMatches(filter, tx);
  if (byEvent) conditions.push(byEvent);
  if (filter.djId) conditions.push(djMatches(filter.djId, tx));
  return conditions.length ? and(...conditions) : undefined;
}

/** The days with the ids, with details, sorted by date. */
async function findManyByIds(
  ids: readonly number[],
  order: "asc" | "desc",
  tx?: Tx,
): Promise<OpeningDayDetails[]> {
  if (ids.length === 0) return [];
  const rows = await exec(tx).query.openingDays.findMany({
    where: inArray(openingDays.id, [...ids]),
    orderBy: [order === "asc" ? asc(openingDays.date) : desc(openingDays.date)],
    with: withDetails,
  });
  return rows.map(toDetails);
}

export const openingDayRepository = {
  async findByDate(date: string, tx?: Tx): Promise<OpeningDayDetails | undefined> {
    const row = await exec(tx).query.openingDays.findFirst({
      where: eq(openingDays.date, date),
      with: withDetails,
    });
    return row ? toDetails(row) : undefined;
  },

  /** Plain row, e.g. for scope checks; with `lock` inside a transaction (see RowLock). */
  async findRowByDate(date: string, tx?: Tx, lock?: RowLock): Promise<OpeningDayRow | undefined> {
    const query = exec(tx).select().from(openingDays).where(eq(openingDays.date, date)).limit(1);
    const [row] = await (lock ? query.for(LOCK_STRENGTH[lock]) : query);
    return row;
  },

  async findRowById(id: number, tx?: Tx, lock?: RowLock): Promise<OpeningDayRow | undefined> {
    const query = exec(tx).select().from(openingDays).where(eq(openingDays.id, id)).limit(1);
    const [row] = await (lock ? query.for(LOCK_STRENGTH[lock]) : query);
    return row;
  },

  /**
   * Newest first, with the details needed for OpeningDaySummary. The filters are applied in
   * a plain query for the ids (the event filters are correlated subqueries), and the details
   * are then loaded for the page.
   */
  async search(
    search: OpeningDaySearch,
    tx?: Tx,
  ): Promise<{ items: OpeningDayDetails[]; total: number }> {
    const where = searchWhere(search, tx);
    const [idRows, [{ n }]] = await Promise.all([
      exec(tx)
        .select({ id: openingDays.id })
        .from(openingDays)
        .where(where)
        .orderBy(desc(openingDays.date))
        .limit(search.limit)
        .offset(search.offset),
      exec(tx).select({ n: count() }).from(openingDays).where(where),
    ]);
    const items = await findManyByIds(
      idRows.map((r) => r.id),
      "desc",
      tx,
    );
    return { items, total: n };
  },

  /** Every day that matches the filters, with details, sorted by date (stats, comparisons). */
  async list(
    filter: OpeningDayFilter,
    order: "asc" | "desc",
    tx?: Tx,
  ): Promise<OpeningDayDetails[]> {
    const idRows = await exec(tx)
      .select({ id: openingDays.id })
      .from(openingDays)
      .where(searchWhere(filter, tx));
    return findManyByIds(
      idRows.map((r) => r.id),
      order,
      tx,
    );
  },

  async create(day: NewOpeningDay, tx?: Tx): Promise<OpeningDayRow> {
    const [row] = await exec(tx).insert(openingDays).values(day).returning();
    return row;
  },

  async update(id: number, changes: OpeningDayChanges, tx?: Tx): Promise<OpeningDayRow> {
    const [row] = await exec(tx)
      .update(openingDays)
      .set(changes)
      .where(eq(openingDays.id, id))
      .returning();
    return row;
  },

  /** Closes the day (FR-010) with who and when; now() is the time of the transaction. */
  async close(id: number, userId: number, tx?: Tx): Promise<void> {
    await exec(tx)
      .update(openingDays)
      .set({ status: "closed", closedBy: userId, closedAt: sql`now()` })
      .where(eq(openingDays.id, id));
  },

  /** What is registered on the day, in the order of REGISTRATIONS; one query. */
  async registrationsOf(id: number, tx?: Tx): Promise<DayRegistration[]> {
    const [row] = await exec(tx)
      .select({
        revenues: registeredOn(revenues, revenues.openingDayId, id),
        guest_counts: registeredOn(guestCounts, guestCounts.openingDayId, id),
        cash_count: registeredOn(cashCounts, cashCounts.openingDayId, id),
        night_report: registeredOn(nightReports, nightReports.openingDayId, id),
        expenses: registeredOn(expenses, expenses.openingDayId, id),
      })
      .from(openingDays)
      .where(eq(openingDays.id, id));
    return row ? REGISTRATIONS.filter((kind) => row[kind]) : [];
  },

  /**
   * Deletes the day with its events and lineup (ON DELETE CASCADE). Registrations refer to the
   * day with ON DELETE RESTRICT, so the database refuses a day that has any.
   */
  async delete(id: number, tx?: Tx): Promise<void> {
    await exec(tx).delete(openingDays).where(eq(openingDays.id, id));
  },

  // ---- Events and lineup

  async findEventById(id: number, tx?: Tx): Promise<EventRow | undefined> {
    const [row] = await exec(tx).select().from(events).where(eq(events.id, id)).limit(1);
    return row;
  },

  async findEventWithLineup(id: number, tx?: Tx): Promise<EventData | undefined> {
    const row = await exec(tx).query.events.findFirst({
      where: eq(events.id, id),
      with: withDetails.events.with,
    });
    return row ? toEventData(row) : undefined;
  },

  async createEvent(openingDayId: number, event: NewEvent, tx?: Tx): Promise<EventRow> {
    const [row] = await exec(tx)
      .insert(events)
      .values({ ...event, openingDayId })
      .returning();
    return row;
  },

  async updateEvent(id: number, changes: EventChanges, tx?: Tx): Promise<EventRow> {
    const [row] = await exec(tx).update(events).set(changes).where(eq(events.id, id)).returning();
    return row;
  },

  async deleteEvent(id: number, tx?: Tx): Promise<void> {
    await exec(tx).delete(events).where(eq(events.id, id));
  },

  /** Replaces the lineup with `djIds` in the given order. */
  async setLineup(eventId: number, djIds: readonly number[], tx?: Tx): Promise<void> {
    await exec(tx).delete(eventDjs).where(eq(eventDjs.eventId, eventId));
    if (djIds.length === 0) return;
    await exec(tx)
      .insert(eventDjs)
      .values(djIds.map((djId, position) => ({ eventId, djId, position })));
  },
};
