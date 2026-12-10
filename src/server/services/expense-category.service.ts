import "server-only";
import {
  expenseCategoryRepository,
  type ExpenseCategoryChanges,
  type ExpenseCategoryData,
} from "@/server/repositories/expense-category.repository";
import type { ExpenseGroup } from "@/server/repositories/expense.repository";
import { runInTransaction, type Tx } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { ConflictError, ForbiddenError, NotFoundError } from "./errors";

// The manager's expense categories (US-08, FR-014, quickstart V11 steps 1–2). A new category
// can be used at once. A category that is used, or one of the seeded system categories, can
// only be renamed or hidden, so old figures never change; a hidden category cannot be chosen
// for new expenses (checked where expenses and fixed costs are saved). Every change is saved
// in the same transaction as its history entries (FR-030).

const NOT_FOUND = "Kategorien findes ikke.";
const NAME_EXISTS = "Der findes allerede en kategori med det navn.";
const IN_USE = "Kategorien er brugt og kan kun skjules";
const SYSTEM = "Kategorien er en standardkategori og kan kun skjules";

export type ExpenseCategoryCreateInput = { name: string; group: ExpenseGroup };
export type ExpenseCategoryUpdateInput = ExpenseCategoryChanges;

function assertManager(user: SessionUser) {
  if (user.role !== "manager") throw new ForbiddenError();
}

/** The values that go into the history for a category. */
function auditValues(c: ExpenseCategoryData) {
  return { name: c.name, group: c.group, isHidden: c.isHidden };
}

async function findOrThrow(id: number, tx: Tx): Promise<ExpenseCategoryData> {
  const found = await expenseCategoryRepository.findById(id, tx);
  if (!found) throw new NotFoundError(NOT_FOUND);
  return found;
}

/** Names are unique regardless of case; a category may keep its own name in a new spelling. */
async function assertNameFree(name: string, tx: Tx, ownId?: number) {
  const clash = await expenseCategoryRepository.findByName(name, tx);
  if (clash && clash.id !== ownId) throw new ConflictError(NAME_EXISTS);
}

export const expenseCategoryService = {
  async create(user: SessionUser, input: ExpenseCategoryCreateInput): Promise<ExpenseCategoryData> {
    assertManager(user);
    return runInTransaction(async (tx) => {
      await assertNameFree(input.name, tx);
      const id = await expenseCategoryRepository.create({ name: input.name, group: input.group }, tx);
      const saved = await findOrThrow(id, tx);
      await auditService.create(
        { userId: user.id, entityType: "expense_category", entityId: id },
        auditValues(saved),
        tx,
      );
      return saved;
    });
  },

  /** Renames, hides or shows the category. The group never changes. */
  async update(user: SessionUser, id: number, input: ExpenseCategoryUpdateInput): Promise<ExpenseCategoryData> {
    assertManager(user);
    return runInTransaction(async (tx) => {
      const current = await expenseCategoryRepository.findById(id, tx, "change");
      if (!current) throw new NotFoundError(NOT_FOUND);
      if (input.name !== undefined) await assertNameFree(input.name, tx, id);

      const changes: ExpenseCategoryChanges = {};
      if (input.name !== undefined) changes.name = input.name;
      if (input.isHidden !== undefined) changes.isHidden = input.isHidden;
      await expenseCategoryRepository.update(id, changes, tx);

      const saved = await findOrThrow(id, tx);
      await auditService.update(
        { userId: user.id, entityType: "expense_category", entityId: id },
        auditValues(current),
        auditValues(saved),
        tx,
      );
      return saved;
    });
  },

  /** Only an unused category that the manager added; anything else can only be hidden (409). */
  async delete(user: SessionUser, id: number): Promise<void> {
    assertManager(user);
    await runInTransaction(async (tx) => {
      // Lock first, then read the use again: an expense saved meanwhile is seen, and a new
      // one waits until the category is gone.
      if (!(await expenseCategoryRepository.findById(id, tx, "delete"))) throw new NotFoundError(NOT_FOUND);
      const current = await findOrThrow(id, tx);
      if (current.isSystem) throw new ConflictError(SYSTEM);
      if (current.inUse) throw new ConflictError(IN_USE);

      await expenseCategoryRepository.delete(id, tx);
      await auditService.delete(
        { userId: user.id, entityType: "expense_category", entityId: id },
        auditValues(current),
        tx,
      );
    });
  },
};
