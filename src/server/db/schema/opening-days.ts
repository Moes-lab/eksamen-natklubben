import "server-only";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { ore, timestamps } from "./columns";
import { djOrigin, eventType, openingDayStatus, specialCondition } from "./enums";

// data-model.md: opening_days. One opening day per date (FR-004).
export const openingDays = pgTable(
  "opening_days",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    date: date("date", { mode: "string" }).notNull().unique("opening_days_date_key"),
    ageLimit: smallint("age_limit").notNull(),
    entrancePriceOre: ore("entrance_price_ore"),
    specialCondition: specialCondition("special_condition"),
    specialConditionNote: text("special_condition_note"),
    status: openingDayStatus("status").notNull().default("planned"),
    closedBy: integer("closed_by").references(() => users.id),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdBy: integer("created_by")
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    check("opening_days_age_limit", sql`${t.ageLimit} BETWEEN 16 AND 30`),
    check(
      "opening_days_entrance_price",
      sql`${t.entrancePriceOre} IS NULL OR ${t.entrancePriceOre} >= 0`,
    ),
    check(
      "opening_days_special_condition_note_length",
      sql`${t.specialConditionNote} IS NULL OR char_length(${t.specialConditionNote}) <= 200`,
    ),
    check(
      "opening_days_closed_consistent",
      sql`(${t.status} = 'closed') = (${t.closedAt} IS NOT NULL)`,
    ),
  ],
);

// data-model.md: organizers. Names are unique regardless of case.
export const organizers = pgTable(
  "organizers",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: text("name").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("organizers_name_lower_idx").on(sql`lower(${t.name})`),
    check("organizers_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 120`),
  ],
);

// data-model.md: djs.
export const djs = pgTable(
  "djs",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: text("name").notNull(),
    origin: djOrigin("origin"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("djs_name_lower_idx").on(sql`lower(${t.name})`),
    check("djs_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 120`),
  ],
);

// data-model.md: events. Several events on one date share the day's figures (Å-14).
export const events = pgTable(
  "events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    openingDayId: integer("opening_day_id")
      .notNull()
      .references(() => openingDays.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: eventType("type").notNull().default("club_night"),
    genre: text("genre"),
    organizerId: integer("organizer_id").references(() => organizers.id, {
      onDelete: "restrict",
    }),
    position: smallint("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index("events_opening_day_id_idx").on(t.openingDayId),
    index("events_organizer_id_idx").on(t.organizerId),
    check("events_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 120`),
    check("events_genre_length", sql`${t.genre} IS NULL OR char_length(${t.genre}) <= 60`),
    check("events_position", sql`${t.position} >= 0`),
  ],
);

// data-model.md: event_djs (lineup).
export const eventDjs = pgTable(
  "event_djs",
  {
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    djId: integer("dj_id")
      .notNull()
      .references(() => djs.id, { onDelete: "restrict" }),
    position: smallint("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.djId] }),
    index("event_djs_dj_id_idx").on(t.djId),
  ],
);

export type OpeningDayRow = typeof openingDays.$inferSelect;
export type NewOpeningDayRow = typeof openingDays.$inferInsert;
export type EventRow = typeof events.$inferSelect;
export type OrganizerRow = typeof organizers.$inferSelect;
export type DjRow = typeof djs.$inferSelect;
