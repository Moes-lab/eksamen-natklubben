import "server-only";
import { expenseCategoryRepository } from "@/server/repositories/expense-category.repository";
import {
  fixedCostRepository,
  type FixedCostChanges,
  type FixedCostData,
} from "@/server/repositories/fixed-cost.repository";
import { runInTransaction, type Tx } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "./errors";

// Fixed costs per month (FR-037, FR-015). Only the manager; the route checks the role too.
// The API uses the month as YYYY-MM, the database as the first day of the month. Every
// change gets history entries with affects_month, because it changes the share of fixed
// costs for every opening day in the month (FR-030).

const NOT_FOUND = "Den faste udgift findes ikke.";

export type FixedCostView = Omit<FixedCostData, "month"> & {
  /** YYYY-MM */
  month: string;
};

export type FixedCostMonthView = {
  month: string;
  items: FixedCostView[];
  totalOre: number;
  openingDayCount: number;
  /** floor(totalOre / openingDayCount); null when the month has no opening days */
  sharePerDayOre: number | null;
};

export type FixedCostCreateInput = {
  month: string;
  categoryId: number;
  amountOre: number;
  note?: string | null;
};

export type FixedCostUpdateInput = Partial<{ amountOre: number; note: string | null }>;

/** "2026-01" → "2026-01-01" */
const toDbMonth = (month: string) => `${month}-01`;
/** "2026-01-01" → "2026-01" */
const toApiMonth = (month: string) => month.slice(0, 7);

function toView(f: FixedCostData): FixedCostView {
  return { ...f, month: toApiMonth(f.month) };
}

/** An empty or blank note is stored as null. */
function cleanNote(text: string | null | undefined): string | null {
  const trimmed = text?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** The values that go into the history for a fixed cost. */
function auditValues(f: FixedCostData) {
  return { month: f.month, categoryId: f.category.id, amountOre: f.amountOre, note: f.note };
}

function assertManager(user: SessionUser) {
  if (user.role !== "manager") throw new ForbiddenError();
}

/** The category exists, is in the group `fixed` and is not hidden (FR-014, FR-037). */
async function assertFixedCategory(categoryId: number, tx: Tx) {
  // Locked "use", so the category is not deleted while the fixed cost is saved.
  const category = await expenseCategoryRepository.findById(categoryId, tx, "use");
  if (!category) {
    throw new ValidationError([{ path: "categoryId", message: "Kategorien findes ikke." }]);
  }
  if (category.group !== "fixed") {
    throw new ValidationError([
      { path: "categoryId", message: "Vælg en kategori i gruppen faste udgifter. Aftenens udgifter registreres på aftenen." },
    ]);
  }
  if (category.isHidden) {
    throw new ValidationError([{ path: "categoryId", message: "Kategorien er skjult og kan ikke vælges." }]);
  }
}

async function findOrThrow(id: number, tx: Tx): Promise<FixedCostData> {
  const found = await fixedCostRepository.findById(id, tx);
  if (!found) throw new NotFoundError(NOT_FOUND);
  return found;
}

export const fixedCostService = {
  /** The month's fixed costs, the number of opening days and the base share per day. */
  async getForMonth(user: SessionUser, month: string): Promise<FixedCostMonthView> {
    assertManager(user);
    const dbMonth = toDbMonth(month);
    const [items, openingDayCount] = await Promise.all([
      fixedCostRepository.listForMonth(dbMonth),
      fixedCostRepository.countOpeningDays(dbMonth),
    ]);
    const totalOre = items.reduce((sum, item) => sum + item.amountOre, 0);
    return {
      month,
      items: items.map(toView),
      totalOre,
      openingDayCount,
      sharePerDayOre: openingDayCount > 0 ? Math.floor(totalOre / openingDayCount) : null,
    };
  },

  /** One fixed cost per category per month; the same month and category again is a conflict. */
  async create(user: SessionUser, input: FixedCostCreateInput): Promise<FixedCostView> {
    assertManager(user);
    return runInTransaction(async (tx) => {
      const month = toDbMonth(input.month);
      await assertFixedCategory(input.categoryId, tx);
      if (await fixedCostRepository.findIdByMonthAndCategory(month, input.categoryId, tx)) {
        throw new ConflictError("Måneden har allerede en fast udgift i den kategori. Ret den i stedet.");
      }
      const id = await fixedCostRepository.create(
        {
          month,
          categoryId: input.categoryId,
          amountOre: input.amountOre,
          note: cleanNote(input.note),
          updatedBy: user.id,
        },
        tx,
      );
      const saved = await findOrThrow(id, tx);
      await auditService.create(
        { userId: user.id, entityType: "fixed_cost", entityId: id, affectsMonth: month },
        auditValues(saved),
        tx,
      );
      return toView(saved);
    });
  },

  /** Changes the amount and/or the note; month and category stay. */
  async update(user: SessionUser, id: number, input: FixedCostUpdateInput): Promise<FixedCostView> {
    assertManager(user);
    return runInTransaction(async (tx) => {
      const current = await findOrThrow(id, tx);
      const changes: FixedCostChanges = {};
      if (input.amountOre !== undefined) changes.amountOre = input.amountOre;
      if (input.note !== undefined) changes.note = cleanNote(input.note);

      await fixedCostRepository.update(id, changes, user.id, tx);
      const saved = await findOrThrow(id, tx);
      await auditService.update(
        { userId: user.id, entityType: "fixed_cost", entityId: id, affectsMonth: current.month },
        auditValues(current),
        auditValues(saved),
        tx,
      );
      return toView(saved);
    });
  },

  /** Deletes the fixed cost. The history keeps the old values. */
  async delete(user: SessionUser, id: number): Promise<void> {
    assertManager(user);
    await runInTransaction(async (tx) => {
      const current = await findOrThrow(id, tx);
      await fixedCostRepository.delete(id, tx);
      await auditService.delete(
        { userId: user.id, entityType: "fixed_cost", entityId: id, affectsMonth: current.month },
        auditValues(current),
        tx,
      );
    });
  },
};
