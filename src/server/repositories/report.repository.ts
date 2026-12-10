import "server-only";
import { and, asc, eq, exists, gte, ilike, inArray, isNull, lt, lte, sql, type SQL } from "drizzle-orm";
import { monthOf } from "@/lib/driftsdato";
import {
  events,
  expenseCategories,
  expenses,
  fixedCosts,
  guestCounts,
  openingDays,
  nightReports,
  organizers,
  revenues,
} from "@/server/db/schema";
import type {
  EventType,
  ExpenseGroup,
  OpeningDayStatus,
  RevenueSource,
  RevenueStatus,
  SpecialCondition,
} from "@/server/db/schema/enums";
import { nextMonth } from "./fixed-cost.repository";
import { likeContains } from "./organizer.repository";
import { exec, type Tx } from "./tx";

// The figures behind the result of an evening and the dashboard (SC-003): for the opening
// days of a period their events, revenues, guest counts and expenses per category, plus the
// fixed costs and all opening days of the months involved (the share of fixed costs is
// always split on every opening day of the month, whatever the filter). Seven queries,
// whatever the length of the period.

export type ReportFilter = {
  from: string;
  to: string;
  eventType?: EventType;
  organizerId?: number;
  /** Part of an event name, regardless of case */
  q?: string;
  /** Leave out opening days with a special condition */
  excludeSpecial?: boolean;
};

export type ReportDay = {
  id: number;
  date: string;
  status: OpeningDayStatus;
  specialCondition: SpecialCondition | null;
  nightReport: { updatedAt: Date; moodScore: number | null; narrativePreview: string | null } | null;
  events: { id: number; name: string; type: EventType; organizer: { id: number; name: string } | null }[];
  revenues: { source: RevenueSource; status: RevenueStatus; amountOre: number | null; missingReason: string | null }[];
  guestCounts: {
    paying: number | null;
    guestList: number | null;
    regularPlusOne: number | null;
    companions: number | null;
  } | null;
  /** Sum per category, sorted by group and name */
  expensesByCategory: { category: { id: number; name: string; group: ExpenseGroup }; amountOre: number }[];
};

export type ReportMonth = {
  /** YYYY-MM-01 */
  month: string;
  /** Σ fixed costs; null when none are registered for the month */
  fixedCostsOre: number | null;
  /** Every opening day in the month, sorted */
  openingDayDates: string[];
};

export type ReportData = { days: ReportDay[]; months: ReportMonth[] };

/** The months from the month of `from` to the month of `to`, as YYYY-MM-01. */
function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  for (let m = monthOf(from); m <= monthOf(to); m = nextMonth(m)) months.push(m);
  return months;
}

function groupByDay<T extends { openingDayId: number }>(rows: readonly T[]): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const row of rows) {
    const list = map.get(row.openingDayId);
    if (list) list.push(row);
    else map.set(row.openingDayId, [row]);
  }
  return map;
}

/** Opening days with at least one event that matches the event filters. */
function eventFilter(filter: ReportFilter, tx?: Tx): SQL | undefined {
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

export const reportRepository = {
  /** The opening days in [from, to] that match the filters, oldest first, with their figures. */
  async load(filter: ReportFilter, tx?: Tx): Promise<ReportData> {
    const db = exec(tx);
    const months = monthsBetween(filter.from, filter.to);
    const firstMonth = months[0];
    const afterLastMonth = nextMonth(months[months.length - 1]);

    const [dayRows, fixedRows, monthDayRows] = await Promise.all([
      db
        .select({
          id: openingDays.id,
          date: openingDays.date,
          status: openingDays.status,
          specialCondition: openingDays.specialCondition,
          nightReport: {
            updatedAt: nightReports.updatedAt,
            moodScore: nightReports.moodScore,
            narrativePreview: sql<string | null>`left(${nightReports.narrative}, 120)`,
          },
        })
        .from(openingDays)
        .leftJoin(nightReports, eq(nightReports.openingDayId, openingDays.id))
        .where(
          and(
            gte(openingDays.date, filter.from),
            lte(openingDays.date, filter.to),
            filter.excludeSpecial ? isNull(openingDays.specialCondition) : undefined,
            eventFilter(filter, tx),
          ),
        )
        .orderBy(asc(openingDays.date)),
      db
        .select({
          month: fixedCosts.month,
          totalOre: sql<number>`sum(${fixedCosts.amountOre})`.mapWith(Number),
        })
        .from(fixedCosts)
        .where(and(gte(fixedCosts.month, firstMonth), lt(fixedCosts.month, afterLastMonth)))
        .groupBy(fixedCosts.month),
      db
        .select({ date: openingDays.date })
        .from(openingDays)
        .where(and(gte(openingDays.date, firstMonth), lt(openingDays.date, afterLastMonth)))
        .orderBy(asc(openingDays.date)),
    ]);

    const fixedByMonth = new Map(fixedRows.map((r) => [r.month, r.totalOre]));
    const monthData: ReportMonth[] = months.map((month) => ({
      month,
      fixedCostsOre: fixedByMonth.get(month) ?? null,
      openingDayDates: monthDayRows.map((r) => r.date).filter((date) => monthOf(date) === month),
    }));
    if (dayRows.length === 0) return { days: [], months: monthData };

    const ids = dayRows.map((d) => d.id);
    const [eventRows, revenueRows, guestRows, expenseRows] = await Promise.all([
      db
        .select({
          openingDayId: events.openingDayId,
          id: events.id,
          name: events.name,
          type: events.type,
          organizerId: organizers.id,
          organizerName: organizers.name,
        })
        .from(events)
        .leftJoin(organizers, eq(organizers.id, events.organizerId))
        .where(inArray(events.openingDayId, ids))
        .orderBy(asc(events.position), asc(events.id)),
      db
        .select({
          openingDayId: revenues.openingDayId,
          source: revenues.source,
          status: revenues.status,
          amountOre: revenues.amountOre,
          missingReason: revenues.missingReason,
        })
        .from(revenues)
        .where(inArray(revenues.openingDayId, ids)),
      db
        .select({
          openingDayId: guestCounts.openingDayId,
          paying: guestCounts.paying,
          guestList: guestCounts.guestList,
          regularPlusOne: guestCounts.regularPlusOne,
          companions: guestCounts.companions,
        })
        .from(guestCounts)
        .where(inArray(guestCounts.openingDayId, ids)),
      db
        .select({
          openingDayId: expenses.openingDayId,
          categoryId: expenseCategories.id,
          categoryName: expenseCategories.name,
          categoryGroup: expenseCategories.group,
          amountOre: sql<number>`sum(${expenses.amountOre})`.mapWith(Number),
        })
        .from(expenses)
        .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
        .where(inArray(expenses.openingDayId, ids))
        .groupBy(expenses.openingDayId, expenseCategories.id, expenseCategories.name, expenseCategories.group)
        .orderBy(asc(expenseCategories.group), asc(sql`lower(${expenseCategories.name})`)),
    ]);

    const eventsByDay = groupByDay(eventRows);
    const revenuesByDay = groupByDay(revenueRows);
    const guestsByDay = new Map(guestRows.map((g) => [g.openingDayId, g]));
    const expensesByDay = groupByDay(expenseRows);

    const days: ReportDay[] = dayRows.map((d) => {
      const guests = guestsByDay.get(d.id);
      return {
        id: d.id,
        date: d.date,
        status: d.status,
        specialCondition: d.specialCondition,
        nightReport: d.nightReport,
        events: (eventsByDay.get(d.id) ?? []).map((e) => ({
          id: e.id,
          name: e.name,
          type: e.type,
          organizer: e.organizerId === null ? null : { id: e.organizerId, name: e.organizerName ?? "" },
        })),
        revenues: (revenuesByDay.get(d.id) ?? []).map((r) => ({
          source: r.source,
          status: r.status,
          amountOre: r.amountOre,
          missingReason: r.missingReason,
        })),
        guestCounts: guests
          ? {
              paying: guests.paying,
              guestList: guests.guestList,
              regularPlusOne: guests.regularPlusOne,
              companions: guests.companions,
            }
          : null,
        expensesByCategory: (expensesByDay.get(d.id) ?? []).map((e) => ({
          category: { id: e.categoryId, name: e.categoryName, group: e.categoryGroup },
          amountOre: e.amountOre,
        })),
      };
    });
    return { days, months: monthData };
  },
};
