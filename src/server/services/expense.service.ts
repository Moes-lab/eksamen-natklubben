import "server-only";
import { randomUUID } from "node:crypto";
import { djRepository } from "@/server/repositories/dj.repository";
import {
  expenseCategoryRepository,
  type ExpenseCategoryData,
} from "@/server/repositories/expense-category.repository";
import {
  expenseRepository,
  type ExpenseChanges,
  type ExpenseData,
  type ExpenseGroup,
} from "@/server/repositories/expense.repository";
import { openingDayRepository } from "@/server/repositories/opening-day.repository";
import { runInTransaction, type Tx } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { splitEvenly } from "./calc/allocation";
import { ForbiddenError, NotFoundError, ValidationError } from "./errors";
import { assertDayAccess } from "./scope";

// Expenses for an evening (US-20, US-07, FR-012, FR-013, FR-015). The booker registers
// artist expenses, the manager all expenses, also after the evening. Rules from
// data-model.md (expenses, "Regler i service-laget"); every change is saved in the same
// transaction as its history entries (FR-030).

const DAY_NOT_FOUND = "Åbningsdagen findes ikke.";
const EXPENSE_NOT_FOUND = "Udgiften findes ikke.";
const ARTIST_ONLY = "Bookeren kan kun registrere og rette artistudgifter.";

/** The groups a role may see and use: the booker only `artist` (Å-12), others all. */
function allowedGroups(user: SessionUser): readonly ExpenseGroup[] | undefined {
  return user.role === "booker" ? ["artist"] : undefined;
}

function mayUseGroup(user: SessionUser, group: ExpenseGroup): boolean {
  const groups = allowedGroups(user);
  return !groups || groups.includes(group);
}

export type ExpenseView = Omit<ExpenseData, "openingDayId">;
export type ExpenseListView = { date: string; items: ExpenseView[]; totalOre: number };
export type ExpenseCreateResultView = { allocationGroupId: string | null; items: ExpenseView[] };
export type ExpenseCategoryView = ExpenseCategoryData;

export type ExpenseCreateInput = {
  categoryId: number;
  amountOre: number;
  description?: string | null;
  djId?: number | null;
  dates: string[];
};

export type ExpenseUpdateInput = Partial<{
  categoryId: number;
  amountOre: number;
  description: string | null;
  djId: number | null;
}>;

function toView(expense: ExpenseData): ExpenseView {
  const { openingDayId, ...rest } = expense;
  void openingDayId;
  return rest;
}

/** An empty or blank description is stored as null. */
function cleanDescription(text: string | null | undefined): string | null {
  const trimmed = text?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** The values that go into the history for an expense. */
function auditValues(e: ExpenseData) {
  return {
    date: e.date,
    categoryId: e.category.id,
    amountOre: e.amountOre,
    description: e.description,
    djId: e.dj?.id ?? null,
    allocationGroupId: e.allocationGroupId,
  };
}

/**
 * The category may be used for a new or changed expense: it exists (else 422), the role
 * may use its group (else 403), it is not `fixed` and not hidden (else 422, FR-014).
 */
async function assertUsableCategory(user: SessionUser, categoryId: number, tx: Tx) {
  // Locked "use", so the category is not deleted while the expense is saved.
  const category = await expenseCategoryRepository.findById(categoryId, tx, "use");
  if (!category) {
    throw new ValidationError([{ path: "categoryId", message: "Kategorien findes ikke." }]);
  }
  if (!mayUseGroup(user, category.group)) throw new ForbiddenError(ARTIST_ONLY);
  if (category.group === "fixed") {
    throw new ValidationError([
      { path: "categoryId", message: "Faste udgifter registreres pr. måned under Faste udgifter." },
    ]);
  }
  if (category.isHidden) {
    throw new ValidationError([{ path: "categoryId", message: "Kategorien er skjult og kan ikke vælges." }]);
  }
  return category;
}

async function assertDj(djId: number | null | undefined, tx: Tx) {
  if (djId === null || djId === undefined) return;
  if (!(await djRepository.findById(djId, tx))) {
    throw new ValidationError([{ path: "djId", message: "DJ'en findes ikke." }]);
  }
}

/** The expense with access checked for a change: role, group and the evening's scope. */
async function expenseForChange(user: SessionUser, id: number, tx: Tx) {
  const expense = await expenseRepository.findById(id, tx);
  if (!expense) throw new NotFoundError(EXPENSE_NOT_FOUND);
  if (!mayUseGroup(user, expense.category.group)) throw new ForbiddenError(ARTIST_ONLY);
  // Locked, so the evening is not closed while the expense changes.
  const day = await openingDayRepository.findRowById(expense.openingDayId, tx, "share");
  if (!day) throw new NotFoundError(DAY_NOT_FOUND);
  // Booker: only planned evenings. Manager: also closed evenings (Å-04).
  assertDayAccess(user, day, "update");
  return expense;
}

export const expenseService = {
  /** The evening's expenses; the booker only sees the group `artist`. */
  async listForDay(user: SessionUser, date: string): Promise<ExpenseListView> {
    const day = await openingDayRepository.findRowByDate(date);
    if (!day) throw new NotFoundError(DAY_NOT_FOUND);
    assertDayAccess(user, day, "read");
    const items = await expenseRepository.listForDay(day.id, { groups: allowedGroups(user) });
    return {
      date,
      items: items.map(toView),
      totalOre: items.reduce((sum, e) => sum + e.amountOre, 0),
    };
  },

  /**
   * One expense on 1–7 evenings. With several dates the amount is split evenly by date
   * (splitEvenly: the first evenings get 1 øre extra) and the rows share an
   * allocation_group_id (Å-08). All dates must be opening days, else nothing is saved.
   */
  async create(user: SessionUser, input: ExpenseCreateInput): Promise<ExpenseCreateResultView> {
    return runInTransaction(async (tx) => {
      await assertUsableCategory(user, input.categoryId, tx);
      await assertDj(input.djId, tx);

      const dates = [...new Set(input.dates)].sort();
      const days = [];
      for (const date of dates) {
        const day = await openingDayRepository.findRowByDate(date, tx, "share");
        if (!day) throw new NotFoundError(`Der er ingen åbningsdag ${date}.`);
        assertDayAccess(user, day, "update");
        days.push(day);
      }

      const parts = splitEvenly(input.amountOre, days.length);
      const allocationGroupId = days.length > 1 ? randomUUID() : null;
      const description = cleanDescription(input.description);
      const ids = await expenseRepository.insertMany(
        days.map((day, i) => ({
          openingDayId: day.id,
          categoryId: input.categoryId,
          amountOre: parts[i],
          description,
          djId: input.djId ?? null,
          allocationGroupId,
          createdBy: user.id,
        })),
        tx,
      );

      const items = await expenseRepository.findByIds(ids, tx);
      for (const item of items) {
        await auditService.create(
          { userId: user.id, entityType: "expense", entityId: item.id, openingDayDate: item.date },
          auditValues(item),
          tx,
        );
      }
      return { allocationGroupId, items: items.map(toView) };
    });
  },

  async update(user: SessionUser, id: number, input: ExpenseUpdateInput): Promise<ExpenseView> {
    return runInTransaction(async (tx) => {
      const current = await expenseForChange(user, id, tx);

      const changes: ExpenseChanges = {};
      if (input.categoryId !== undefined && input.categoryId !== current.category.id) {
        await assertUsableCategory(user, input.categoryId, tx);
        changes.categoryId = input.categoryId;
      }
      if (input.amountOre !== undefined) changes.amountOre = input.amountOre;
      if (input.description !== undefined) changes.description = cleanDescription(input.description);
      if (input.djId !== undefined) {
        await assertDj(input.djId, tx);
        changes.djId = input.djId;
      }

      await expenseRepository.update(id, changes, user.id, tx);
      const saved = (await expenseRepository.findById(id, tx))!;
      await auditService.update(
        { userId: user.id, entityType: "expense", entityId: id, openingDayDate: saved.date },
        auditValues(current),
        auditValues(saved),
        tx,
      );
      return toView(saved);
    });
  },

  /** Deletes one expense (e.g. a cancelled DJ). The history keeps the old values. */
  async delete(user: SessionUser, id: number): Promise<void> {
    await runInTransaction(async (tx) => {
      const current = await expenseForChange(user, id, tx);
      await expenseRepository.delete(id, tx);
      await auditService.delete(
        { userId: user.id, entityType: "expense", entityId: id, openingDayDate: current.date },
        auditValues(current),
        tx,
      );
    });
  },

  /** Categories sorted by group and name; the booker only `artist` (FR-014). */
  async listCategories(user: SessionUser, includeHidden: boolean): Promise<ExpenseCategoryView[]> {
    return expenseCategoryRepository.list({ includeHidden, groups: allowedGroups(user) });
  },
};
