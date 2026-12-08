import "server-only";
import { and, asc, count, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import {
  eventDjs,
  events,
  openingDays,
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
  revenues: { source: RevenueSource; status: RevenueStatus; amountOre: number | null }[];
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

export type OpeningDaySearch = {
  from?: string;
  to?: string;
  status?: OpeningDayStatus;
  /** Upper bound from the role's scope (shift manager: driftsdato) */
  maxDate?: string;
  limit: number;
  offset: number;
};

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
  revenues: { columns: { source: T, status: T, amountOre: T } },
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

function searchWhere(search: Omit<OpeningDaySearch, "limit" | "offset">): SQL | undefined {
  const conditions: SQL[] = [];
  if (search.from) conditions.push(gte(openingDays.date, search.from));
  if (search.to) conditions.push(lte(openingDays.date, search.to));
  if (search.maxDate) conditions.push(lte(openingDays.date, search.maxDate));
  if (search.status) conditions.push(eq(openingDays.status, search.status));
  return conditions.length ? and(...conditions) : undefined;
}

export const openingDayRepository = {
  async findByDate(date: string, tx?: Tx): Promise<OpeningDayDetails | undefined> {
    const row = await exec(tx).query.openingDays.findFirst({
      where: eq(openingDays.date, date),
      with: withDetails,
    });
    return row ? toDetails(row) : undefined;
  },

  /** Plain row, e.g. for scope checks. */
  async findRowByDate(date: string, tx?: Tx): Promise<OpeningDayRow | undefined> {
    const [row] = await exec(tx)
      .select()
      .from(openingDays)
      .where(eq(openingDays.date, date))
      .limit(1);
    return row;
  },

  async findRowById(id: number, tx?: Tx): Promise<OpeningDayRow | undefined> {
    const [row] = await exec(tx).select().from(openingDays).where(eq(openingDays.id, id)).limit(1);
    return row;
  },

  /** Newest first, with the details needed for OpeningDaySummary. */
  async search(
    search: OpeningDaySearch,
    tx?: Tx,
  ): Promise<{ items: OpeningDayDetails[]; total: number }> {
    const where = searchWhere(search);
    const [rows, [{ n }]] = await Promise.all([
      exec(tx).query.openingDays.findMany({
        where,
        orderBy: [desc(openingDays.date)],
        limit: search.limit,
        offset: search.offset,
        with: withDetails,
      }),
      exec(tx).select({ n: count() }).from(openingDays).where(where),
    ]);
    return { items: rows.map(toDetails), total: n };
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
