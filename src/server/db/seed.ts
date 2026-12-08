import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "./client";
import { expenseCategories } from "./schema";
import type { ExpenseGroup } from "./schema/enums";

// data-model.md: expense_categories, Seed. Seeded categories can be renamed and hidden
// but not deleted (is_system).
export const SEED_CATEGORIES: ReadonlyArray<{ name: string; group: ExpenseGroup }> = [
  { name: "DJ-honorar", group: "artist" },
  { name: "Fly", group: "artist" },
  { name: "Hotel", group: "artist" },
  { name: "Personale", group: "staff" },
  { name: "Øvrige", group: "other" },
  { name: "Husleje", group: "fixed" },
];

/**
 * Inserts the system categories once. Idempotent: if system categories already exist
 * (possibly renamed or hidden by the manager), nothing is inserted, so running it at
 * every startup never brings a renamed category back.
 */
export async function seed(db: Db): Promise<void> {
  const existing = await db
    .select({ id: expenseCategories.id })
    .from(expenseCategories)
    .where(eq(expenseCategories.isSystem, true))
    .limit(1);
  if (existing.length > 0) return;

  await db
    .insert(expenseCategories)
    .values(SEED_CATEGORIES.map((c) => ({ ...c, isSystem: true })))
    .onConflictDoNothing();
}
