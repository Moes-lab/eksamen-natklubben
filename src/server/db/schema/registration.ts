import "server-only";
import { sql } from "drizzle-orm";
import { check, integer, pgTable, smallint, text, unique } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { ore, timestamps } from "./columns";
import { revenueSource, revenueStatus } from "./enums";
import { openingDays } from "./opening-days";

// data-model.md: revenues. One registration per source per evening (FR-007).
export const revenues = pgTable(
  "revenues",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    openingDayId: integer("opening_day_id")
      .notNull()
      .references(() => openingDays.id, { onDelete: "restrict" }),
    source: revenueSource("source").notNull(),
    status: revenueStatus("status").notNull(),
    amountOre: ore("amount_ore"),
    missingReason: text("missing_reason"),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    unique("revenues_opening_day_source_key").on(t.openingDayId, t.source),
    // FR-016, FR-035
    check(
      "revenues_status_amount",
      sql`(${t.status} = 'registered' AND ${t.amountOre} >= 0 AND ${t.missingReason} IS NULL)
        OR (${t.status} = 'closed' AND ${t.amountOre} = 0 AND ${t.missingReason} IS NULL)
        OR (${t.status} = 'missing' AND ${t.amountOre} IS NULL AND ${t.missingReason} IS NOT NULL)`,
    ),
    check(
      "revenues_missing_reason_length",
      sql`${t.missingReason} IS NULL OR char_length(${t.missingReason}) <= 200`,
    ),
  ],
);

// data-model.md: guest_counts. null = missing. No data about individual guests (FR-017).
export const guestCounts = pgTable(
  "guest_counts",
  {
    openingDayId: integer("opening_day_id")
      .primaryKey()
      .references(() => openingDays.id, { onDelete: "restrict" }),
    paying: integer("paying"),
    guestList: integer("guest_list"),
    regularPlusOne: integer("regular_plus_one"),
    companions: integer("companions"),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    check("guest_counts_paying", sql`${t.paying} IS NULL OR ${t.paying} >= 0`),
    check("guest_counts_guest_list", sql`${t.guestList} IS NULL OR ${t.guestList} >= 0`),
    check(
      "guest_counts_regular_plus_one",
      sql`${t.regularPlusOne} IS NULL OR ${t.regularPlusOne} >= 0`,
    ),
    check("guest_counts_companions", sql`${t.companions} IS NULL OR ${t.companions} >= 0`),
  ],
);

// data-model.md: cash_counts. Never part of revenue or result.
export const cashCounts = pgTable(
  "cash_counts",
  {
    openingDayId: integer("opening_day_id")
      .primaryKey()
      .references(() => openingDays.id, { onDelete: "restrict" }),
    // May be negative (FR-036)
    differenceOre: ore("difference_ore"),
    floatStartOre: ore("float_start_ore"),
    cashTotalOre: ore("cash_total_ore"),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    check("cash_counts_float_start", sql`${t.floatStartOre} IS NULL OR ${t.floatStartOre} >= 0`),
    check("cash_counts_cash_total", sql`${t.cashTotalOre} IS NULL OR ${t.cashTotalOre} >= 0`),
  ],
);

// data-model.md: night_reports.
export const nightReports = pgTable(
  "night_reports",
  {
    openingDayId: integer("opening_day_id")
      .primaryKey()
      .references(() => openingDays.id, { onDelete: "restrict" }),
    moodScore: smallint("mood_score"),
    moodComment: text("mood_comment"),
    narrative: text("narrative"),
    problems: text("problems"),
    damages: text("damages"),
    followUpNotes: text("follow_up_notes"),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    check("night_reports_mood_score", sql`${t.moodScore} IS NULL OR ${t.moodScore} BETWEEN 1 AND 5`),
    check(
      "night_reports_mood_comment_length",
      sql`${t.moodComment} IS NULL OR char_length(${t.moodComment}) <= 500`,
    ),
    check(
      "night_reports_narrative_length",
      sql`${t.narrative} IS NULL OR char_length(${t.narrative}) <= 5000`,
    ),
    check(
      "night_reports_problems_length",
      sql`${t.problems} IS NULL OR char_length(${t.problems}) <= 5000`,
    ),
    check(
      "night_reports_damages_length",
      sql`${t.damages} IS NULL OR char_length(${t.damages}) <= 5000`,
    ),
    check(
      "night_reports_follow_up_notes_length",
      sql`${t.followUpNotes} IS NULL OR char_length(${t.followUpNotes}) <= 5000`,
    ),
  ],
);

export type RevenueRow = typeof revenues.$inferSelect;
export type GuestCountsRow = typeof guestCounts.$inferSelect;
export type CashCountRow = typeof cashCounts.$inferSelect;
export type NightReportRow = typeof nightReports.$inferSelect;
