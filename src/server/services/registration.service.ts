import "server-only";
import {
  cashCountRepository,
  type CashCountData,
  type CashCountValues,
} from "@/server/repositories/cash-count.repository";
import {
  guestCountRepository,
  type GuestCountData,
  type GuestCountValues,
} from "@/server/repositories/guest-count.repository";
import {
  nightReportRepository,
  type NightReportData,
  type NightReportValues,
} from "@/server/repositories/night-report.repository";
import { openingDayRepository } from "@/server/repositories/opening-day.repository";
import {
  revenueRepository,
  type RevenueData,
  type RevenueSource,
  type RevenueStatus,
  type RevenueValues,
  type UserRefData,
} from "@/server/repositories/revenue.repository";
import { runInTransaction, type Tx } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { guestTotal, REVENUE_SOURCES, revenueTotal } from "./calc/day-summary";
import { NotFoundError } from "./errors";
import { assertDayAccess, type DayAction } from "./scope";

// Registration of an evening: revenues, guest counts, cash count and night report
// (US-14, US-15, US-16, FR-007–FR-009, FR-035, FR-036). Every change is saved in the same
// transaction as its history entries (FR-030).

const DAY_NOT_FOUND = "Åbningsdagen findes ikke.";

/** Revenue in contracts/openapi.yaml: a source without a row is `not_registered`. */
export type RevenueView = {
  source: RevenueSource;
  status: RevenueStatus | "not_registered";
  amountOre: number | null;
  missingReason: string | null;
  updatedBy: UserRefData | null;
  updatedAt: Date | null;
};

export type RevenueListView = {
  date: string;
  items: RevenueView[];
  totalOre: number | null;
  isProvisional: boolean;
};

export type RevenueInput =
  | { status: "registered"; amountOre: number }
  | { status: "closed" }
  | { status: "missing"; missingReason: string };

export type GuestCountsInput = Partial<GuestCountValues>;
export type CashCountInput = Partial<CashCountValues>;
export type NightReportInput = Partial<NightReportValues>;

type Registered = { updatedBy: UserRefData | null; updatedAt: Date | null };
export type GuestCountsView = GuestCountValues & Registered & { totalGuests: number | null };
export type CashCountView = CashCountValues & Registered;
export type NightReportView = NightReportValues & Registered & { exists: boolean };

const EMPTY_GUESTS: GuestCountValues = {
  paying: null,
  guestList: null,
  regularPlusOne: null,
  companions: null,
};
const EMPTY_CASH: CashCountValues = { differenceOre: null, floatStartOre: null, cashTotalOre: null };
const EMPTY_REPORT: NightReportValues = {
  moodScore: null,
  moodComment: null,
  narrative: null,
  problems: null,
  damages: null,
  followUpNotes: null,
};

function toRevenueView(source: RevenueSource, row: RevenueData | undefined): RevenueView {
  return {
    source,
    status: row?.status ?? "not_registered",
    amountOre: row?.amountOre ?? null,
    missingReason: row?.missingReason ?? null,
    updatedBy: row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

function revenueListView(date: string, rows: RevenueData[]): RevenueListView {
  const { totalOre, isProvisional } = revenueTotal(rows);
  return {
    date,
    items: REVENUE_SOURCES.map((s) =>
      toRevenueView(
        s,
        rows.find((r) => r.source === s),
      ),
    ),
    totalOre,
    isProvisional,
  };
}

function guestCountsView(row: GuestCountData | undefined): GuestCountsView {
  return {
    ...pick(row, EMPTY_GUESTS),
    totalGuests: guestTotal(row),
    updatedBy: row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

function cashCountView(row: CashCountData | undefined): CashCountView {
  return {
    ...pick(row, EMPTY_CASH),
    updatedBy: row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

function nightReportView(row: NightReportData | undefined): NightReportView {
  return {
    exists: !!row,
    ...pick(row, EMPTY_REPORT),
    updatedBy: row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

/** Only the value fields of a stored row (or the empty values if there is no row). */
function pick<T extends Record<string, unknown>>(row: T | undefined, empty: T): T {
  if (!row) return empty;
  return Object.fromEntries(Object.keys(empty).map((k) => [k, row[k]])) as T;
}

/** Values to store: fields in `input` replace the current ones, the rest are kept. */
function merge<T extends Record<string, unknown>>(current: T, input: Partial<T>): T {
  const next = { ...current };
  for (const key of Object.keys(current) as (keyof T)[]) {
    if (input[key] !== undefined) next[key] = input[key] as T[keyof T];
  }
  return next;
}

/**
 * The day for `date`, or 404. Access is checked for `action`. A change locks the day, so it
 * cannot be closed meanwhile, and a change that waited for a closing sees the closed day.
 */
async function dayFor(user: SessionUser, date: string, action: DayAction, tx?: Tx) {
  const day = await openingDayRepository.findRowByDate(date, tx, action === "read" ? undefined : "share");
  if (!day) throw new NotFoundError(DAY_NOT_FOUND);
  assertDayAccess(user, day, action);
  return day;
}

export const registrationService = {
  async getRevenues(user: SessionUser, date: string): Promise<RevenueListView> {
    const day = await dayFor(user, date, "read");
    return revenueListView(date, await revenueRepository.listForDay(day.id));
  },

  async putRevenue(
    user: SessionUser,
    date: string,
    source: RevenueSource,
    input: RevenueInput,
  ): Promise<RevenueView> {
    const values: RevenueValues =
      input.status === "registered"
        ? { status: "registered", amountOre: input.amountOre, missingReason: null }
        : input.status === "closed"
          ? { status: "closed", amountOre: 0, missingReason: null }
          : { status: "missing", amountOre: null, missingReason: input.missingReason };

    return runInTransaction(async (tx) => {
      const day = await dayFor(user, date, "update", tx);
      const old = await revenueRepository.findBySource(day.id, source, tx);
      await revenueRepository.upsert(day.id, source, values, user.id, tx);
      const saved = (await revenueRepository.findBySource(day.id, source, tx))!;

      const ctx = {
        userId: user.id,
        entityType: "revenue",
        entityId: saved.id,
        openingDayDate: date,
      };
      if (old) {
        await auditService.update(
          ctx,
          { source, status: old.status, amountOre: old.amountOre, missingReason: old.missingReason },
          { source, ...values },
          tx,
        );
      } else {
        await auditService.create(ctx, { source, ...values }, tx);
      }
      return toRevenueView(source, saved);
    });
  },

  async getGuestCounts(user: SessionUser, date: string): Promise<GuestCountsView> {
    const day = await dayFor(user, date, "read");
    return guestCountsView(await guestCountRepository.find(day.id));
  },

  async putGuestCounts(
    user: SessionUser,
    date: string,
    input: GuestCountsInput,
  ): Promise<GuestCountsView> {
    return runInTransaction(async (tx) => {
      const day = await dayFor(user, date, "update", tx);
      const old = await guestCountRepository.find(day.id, tx);
      const values = merge(pick(old, EMPTY_GUESTS), input);
      await guestCountRepository.upsert(day.id, values, user.id, tx);

      const ctx = {
        userId: user.id,
        entityType: "guest_counts",
        entityId: day.id,
        openingDayDate: date,
      };
      if (old) await auditService.update(ctx, old, values, tx);
      else await auditService.create(ctx, values, tx);
      return guestCountsView(await guestCountRepository.find(day.id, tx));
    });
  },

  /** Never for booker (x-roles on the route); shift manager only within scope. */
  async getCashCount(user: SessionUser, date: string): Promise<CashCountView> {
    const day = await dayFor(user, date, "read");
    return cashCountView(await cashCountRepository.find(day.id));
  },

  async putCashCount(user: SessionUser, date: string, input: CashCountInput): Promise<CashCountView> {
    return runInTransaction(async (tx) => {
      const day = await dayFor(user, date, "update", tx);
      const old = await cashCountRepository.find(day.id, tx);
      const values = merge(pick(old, EMPTY_CASH), input);
      await cashCountRepository.upsert(day.id, values, user.id, tx);

      const ctx = {
        userId: user.id,
        entityType: "cash_count",
        entityId: day.id,
        openingDayDate: date,
      };
      if (old) await auditService.update(ctx, old, values, tx);
      else await auditService.create(ctx, values, tx);
      return cashCountView(await cashCountRepository.find(day.id, tx));
    });
  },

  async getNightReport(user: SessionUser, date: string): Promise<NightReportView> {
    const day = await dayFor(user, date, "read");
    return nightReportView(await nightReportRepository.find(day.id));
  },

  async putNightReport(
    user: SessionUser,
    date: string,
    input: NightReportInput,
  ): Promise<NightReportView> {
    return runInTransaction(async (tx) => {
      const day = await dayFor(user, date, "update", tx);
      const old = await nightReportRepository.find(day.id, tx);
      const values = merge(pick(old, EMPTY_REPORT), input);
      await nightReportRepository.upsert(day.id, values, user.id, tx);

      const ctx = {
        userId: user.id,
        entityType: "night_report",
        entityId: day.id,
        openingDayDate: date,
      };
      if (old) await auditService.update(ctx, pick(old, EMPTY_REPORT), values, tx);
      else await auditService.create(ctx, values, tx);
      return nightReportView(await nightReportRepository.find(day.id, tx));
    });
  },
};
