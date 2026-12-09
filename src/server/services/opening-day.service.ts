import "server-only";
import { isoWeekday, monthOf } from "@/lib/driftsdato";
import { suggestAgeLimit } from "@/lib/opening-day";
import { djRepository } from "@/server/repositories/dj.repository";
import {
  openingDayRepository,
  type DayRegistration,
  type EventData,
  type EventType,
  type OpeningDayDetails,
  type OpeningDayStatus,
  type SpecialCondition,
  type UserRefData,
} from "@/server/repositories/opening-day.repository";
import { organizerRepository } from "@/server/repositories/organizer.repository";
import { runInTransaction, type Tx } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { guestTotal, isComplete, revenueTotal } from "./calc/day-summary";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "./errors";
import { assertPeriodOrder } from "./period";
import { assertDayAccess, listScope, type DayAction } from "./scope";

// Opening days, events and lineup (US-19, US-22, US-25, FR-004–FR-006, FR-009).

export type EventInput = {
  name: string;
  type?: EventType;
  genre?: string | null;
  organizerId?: number | null;
  djIds?: number[];
  position?: number;
};

export type OpeningDayCreateInput = {
  date: string;
  ageLimit?: number;
  entrancePriceOre?: number | null;
  specialCondition?: SpecialCondition | null;
  specialConditionNote?: string | null;
  events?: EventInput[];
};

export type OpeningDayUpdateInput = {
  ageLimit?: number;
  entrancePriceOre?: number | null;
  specialCondition?: SpecialCondition | null;
  specialConditionNote?: string | null;
};

export type OpeningDaySearchInput = {
  from?: string;
  to?: string;
  status?: OpeningDayStatus;
  organizerId?: number;
  djId?: number;
  eventType?: EventType;
  /** Part of an event name */
  q?: string;
  /** ISO weekday 1–7 */
  weekday?: number;
  excludeSpecial?: boolean;
  limit: number;
  offset: number;
};

/** OpeningDaySummary in contracts/openapi.yaml. */
export type OpeningDaySummary = {
  date: string;
  weekday: number;
  status: OpeningDayStatus;
  ageLimit: number;
  entrancePriceOre: number | null;
  specialCondition: SpecialCondition | null;
  specialConditionNote: string | null;
  events: EventData[];
  payingGuests: number | null;
  totalGuests: number | null;
  revenueTotalOre: number | null;
  isProvisional: boolean;
  nightReportExists: boolean;
  isComplete: boolean;
};

/** OpeningDay in contracts/openapi.yaml. */
export type OpeningDayView = OpeningDaySummary & {
  createdBy: UserRefData;
  createdAt: Date;
  closedBy: UserRefData | null;
  closedAt: Date | null;
};

export type { EventData };

const DAY_NOT_FOUND = "Åbningsdagen findes ikke.";
const EVENT_NOT_FOUND = "Eventet findes ikke.";
const SPECIAL_FIELDS = new Set(["specialCondition", "specialConditionNote"]);
const SHIFT_MANAGER_FIELDS = new Set(["ageLimit", "entrancePriceOre"]);

/** "… fordi der er registreret indtægter og udgifter." */
const REGISTRATION_LABELS: Record<DayRegistration, string> = {
  revenues: "indtægter",
  guest_counts: "gæstetal",
  cash_count: "en kasseopgørelse",
  night_report: "en night report",
  expenses: "udgifter",
};

/** "a", "a og b", "a, b og c" */
function danishList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} og ${items[items.length - 1]}`;
}

/** What the history keeps of a deleted event. */
function deletedEventValues(event: EventData) {
  return {
    name: event.name,
    type: event.type,
    organizerId: event.organizer?.id ?? null,
    djIds: event.djs.map((d) => d.id),
  };
}

export function toSummary(day: OpeningDayDetails): OpeningDaySummary {
  const revenue = revenueTotal(day.revenues);
  return {
    date: day.date,
    weekday: isoWeekday(day.date),
    status: day.status,
    ageLimit: day.ageLimit,
    entrancePriceOre: day.entrancePriceOre,
    specialCondition: day.specialCondition,
    specialConditionNote: day.specialConditionNote,
    events: day.events,
    payingGuests: day.guestCounts?.paying ?? null,
    totalGuests: guestTotal(day.guestCounts),
    revenueTotalOre: revenue.totalOre,
    isProvisional: revenue.isProvisional,
    nightReportExists: day.nightReport !== null,
    isComplete:
      day.status === "closed" ||
      isComplete({
        revenues: day.revenues,
        guestCounts: day.guestCounts,
        cashCount: day.cashCount,
        nightReport: day.nightReport,
        eventCount: day.events.length,
      }),
  };
}

export function toOpeningDayView(day: OpeningDayDetails): OpeningDayView {
  return {
    ...toSummary(day),
    createdBy: day.createdByUser,
    createdAt: day.createdAt,
    closedBy: day.closedByUser,
    closedAt: day.closedAt,
  };
}

/** Checks that the organizer and DJs exist (422 otherwise). */
async function assertReferences(
  input: { organizerId?: number | null; djIds?: number[] },
  prefix: string,
  tx: Tx,
): Promise<void> {
  if (input.organizerId != null && !(await organizerRepository.findById(input.organizerId, tx))) {
    throw new ValidationError([{ path: `${prefix}organizerId`, message: "Arrangøren findes ikke." }]);
  }
  if (input.djIds?.length) {
    const found = await djRepository.findByIds(input.djIds, tx);
    if (found.length !== new Set(input.djIds).size) {
      throw new ValidationError([{ path: `${prefix}djIds`, message: "En eller flere DJs findes ikke." }]);
    }
  }
}

async function createEventIn(
  user: SessionUser,
  day: { id: number; date: string },
  input: EventInput,
  prefix: string,
  tx: Tx,
): Promise<EventData> {
  await assertReferences(input, prefix, tx);
  const { djIds = [], ...fields } = input;
  const event = await openingDayRepository.createEvent(day.id, fields, tx);
  await openingDayRepository.setLineup(event.id, djIds, tx);
  await auditService.create(
    { userId: user.id, entityType: "event", entityId: event.id, openingDayDate: day.date },
    {
      name: event.name,
      type: event.type,
      genre: event.genre,
      organizerId: event.organizerId,
      position: event.position,
      djIds,
    },
    tx,
  );
  return (await openingDayRepository.findEventWithLineup(event.id, tx))!;
}

/**
 * Loads the day an event belongs to and checks the user's access to change it. The day is
 * locked, so it cannot be closed while the event changes (and a change waits for a closing).
 */
async function loadEventForChange(user: SessionUser, eventId: number, tx: Tx) {
  const event = await openingDayRepository.findEventWithLineup(eventId, tx);
  if (!event) throw new NotFoundError(EVENT_NOT_FOUND);
  // The day (and with it the event) may have been deleted while the lock was awaited.
  const day = await openingDayRepository.findRowById(event.openingDayId, tx, "share");
  if (!day) throw new NotFoundError(EVENT_NOT_FOUND);
  assertDayAccess(user, day, "update");
  return { event, day };
}

export const openingDayService = {
  async search(user: SessionUser, input: OpeningDaySearchInput) {
    // A reversed period is a mistake, not a search without results.
    assertPeriodOrder(input);
    const { items, total } = await openingDayRepository.search({ ...input, ...listScope(user) });
    return { items: items.map(toSummary), total, limit: input.limit, offset: input.offset };
  },

  async get(user: SessionUser, date: string): Promise<OpeningDayView> {
    const day = await openingDayRepository.findByDate(date);
    if (!day) throw new NotFoundError(DAY_NOT_FOUND);
    assertDayAccess(user, day, "read");
    return toOpeningDayView(day);
  },

  async create(user: SessionUser, input: OpeningDayCreateInput): Promise<OpeningDayView> {
    assertDayAccess(user, { date: input.date, status: "planned" }, "create");

    await runInTransaction(async (tx) => {
      if (await openingDayRepository.findRowByDate(input.date, tx)) {
        throw new ConflictError("Der findes allerede en åbningsdag på denne dato.");
      }
      const day = await openingDayRepository.create(
        {
          date: input.date,
          ageLimit: input.ageLimit ?? suggestAgeLimit(input.date),
          entrancePriceOre: input.entrancePriceOre ?? null,
          specialCondition: input.specialCondition ?? null,
          specialConditionNote: input.specialConditionNote ?? null,
          createdBy: user.id,
        },
        tx,
      );
      // A new day changes the number of days the month's fixed costs are split on.
      await auditService.create(
        {
          userId: user.id,
          entityType: "opening_day",
          entityId: day.id,
          openingDayDate: day.date,
          affectsMonth: monthOf(day.date),
        },
        {
          date: day.date,
          ageLimit: day.ageLimit,
          entrancePriceOre: day.entrancePriceOre,
          specialCondition: day.specialCondition,
          specialConditionNote: day.specialConditionNote,
          status: day.status,
        },
        tx,
      );
      for (const [i, event] of (input.events ?? []).entries()) {
        await createEventIn(user, day, event, `events.${i}.`, tx);
      }
    });

    return this.get(user, input.date);
  },

  async update(
    user: SessionUser,
    date: string,
    changes: OpeningDayUpdateInput,
  ): Promise<OpeningDayView> {
    const fields = Object.keys(changes);

    await runInTransaction(async (tx) => {
      const day = await openingDayRepository.findRowByDate(date, tx, "update");
      if (!day) throw new NotFoundError(DAY_NOT_FOUND);

      if (user.role === "shift_manager" && fields.some((f) => !SHIFT_MANAGER_FIELDS.has(f))) {
        throw new ForbiddenError("Som shift manager kan du kun ændre aldersgrænse og entrépris.");
      }
      const action: DayAction = fields.every((f) => SPECIAL_FIELDS.has(f))
        ? "update_special"
        : "update";
      assertDayAccess(user, day, action);

      const updated = await openingDayRepository.update(day.id, changes, tx);
      await auditService.update(
        { userId: user.id, entityType: "opening_day", entityId: day.id, openingDayDate: date },
        day,
        Object.fromEntries(fields.map((f) => [f, updated[f as keyof typeof updated]])),
        tx,
      );
    });

    return this.get(user, date);
  },

  /**
   * Deletes a planned evening without registrations, with its events (data-model.md, Tilstande →
   * Åbningsdag). A closed evening, or one with registrations, gives 409. The history keeps the
   * evening and its events; the deletion changes the number of evenings the month's fixed costs
   * are split on, so it is marked as affecting the month.
   */
  async delete(user: SessionUser, date: string): Promise<void> {
    await runInTransaction(async (tx) => {
      // Locked FOR UPDATE: a registration that starts meanwhile waits, and then finds no day.
      const day = await openingDayRepository.findRowByDate(date, tx, "delete");
      if (!day) throw new NotFoundError(DAY_NOT_FOUND);
      if (day.status === "closed") throw new ConflictError("En afsluttet aften kan ikke slettes.");
      assertDayAccess(user, day, "delete");

      const registered = await openingDayRepository.registrationsOf(day.id, tx);
      if (registered.length > 0) {
        const what = danishList(registered.map((kind) => REGISTRATION_LABELS[kind]));
        throw new ConflictError(`Aftenen kan ikke slettes, fordi der er registreret ${what}.`);
      }

      const { events } = (await openingDayRepository.findByDate(date, tx))!;
      for (const event of events) {
        await auditService.delete(
          { userId: user.id, entityType: "event", entityId: event.id, openingDayDate: date },
          deletedEventValues(event),
          tx,
        );
      }
      await auditService.delete(
        {
          userId: user.id,
          entityType: "opening_day",
          entityId: day.id,
          openingDayDate: date,
          affectsMonth: monthOf(date),
        },
        {
          date: day.date,
          ageLimit: day.ageLimit,
          entrancePriceOre: day.entrancePriceOre,
          specialCondition: day.specialCondition,
          specialConditionNote: day.specialConditionNote,
          status: day.status,
        },
        tx,
      );
      await openingDayRepository.delete(day.id, tx);
    });
  },

  async addEvent(user: SessionUser, date: string, input: EventInput): Promise<EventData> {
    return runInTransaction(async (tx) => {
      const day = await openingDayRepository.findRowByDate(date, tx, "share");
      if (!day) throw new NotFoundError(DAY_NOT_FOUND);
      assertDayAccess(user, day, "update");
      return createEventIn(user, day, input, "", tx);
    });
  },

  async updateEvent(
    user: SessionUser,
    eventId: number,
    changes: Partial<EventInput>,
  ): Promise<EventData> {
    return runInTransaction(async (tx) => {
      const { event, day } = await loadEventForChange(user, eventId, tx);
      await assertReferences(changes, "", tx);

      const { djIds, ...fields } = changes;
      if (Object.keys(fields).length > 0) {
        await openingDayRepository.updateEvent(eventId, fields, tx);
      }
      if (djIds !== undefined) {
        await openingDayRepository.setLineup(eventId, djIds, tx);
      }

      const old = {
        name: event.name,
        type: event.type,
        genre: event.genre,
        organizerId: event.organizer?.id ?? null,
        position: event.position,
        djIds: event.djs.map((d) => d.id),
      };
      await auditService.update(
        { userId: user.id, entityType: "event", entityId: eventId, openingDayDate: day.date },
        old,
        changes,
        tx,
      );
      return (await openingDayRepository.findEventWithLineup(eventId, tx))!;
    });
  },

  async deleteEvent(user: SessionUser, eventId: number): Promise<void> {
    await runInTransaction(async (tx) => {
      const { event, day } = await loadEventForChange(user, eventId, tx);
      await openingDayRepository.deleteEvent(eventId, tx);
      await auditService.delete(
        { userId: user.id, entityType: "event", entityId: eventId, openingDayDate: day.date },
        deletedEventValues(event),
        tx,
      );
    });
  },
};
