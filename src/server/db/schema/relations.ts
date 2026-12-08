import "server-only";
import { relations } from "drizzle-orm";
import { users } from "./auth";
import { djs, eventDjs, events, openingDays, organizers } from "./opening-days";
import { cashCounts, guestCounts, nightReports, revenues } from "./registration";

// Relations for Drizzle's relational queries, so an opening day with events, lineup and
// registrations is read in one query (tasks.md T049).

export const openingDaysRelations = relations(openingDays, ({ one, many }) => ({
  events: many(events),
  revenues: many(revenues),
  guestCounts: one(guestCounts, {
    fields: [openingDays.id],
    references: [guestCounts.openingDayId],
  }),
  cashCount: one(cashCounts, {
    fields: [openingDays.id],
    references: [cashCounts.openingDayId],
  }),
  nightReport: one(nightReports, {
    fields: [openingDays.id],
    references: [nightReports.openingDayId],
  }),
  createdByUser: one(users, {
    fields: [openingDays.createdBy],
    references: [users.id],
    relationName: "opening_day_created_by",
  }),
  closedByUser: one(users, {
    fields: [openingDays.closedBy],
    references: [users.id],
    relationName: "opening_day_closed_by",
  }),
}));

export const eventsRelations = relations(events, ({ one, many }) => ({
  openingDay: one(openingDays, { fields: [events.openingDayId], references: [openingDays.id] }),
  organizer: one(organizers, { fields: [events.organizerId], references: [organizers.id] }),
  lineup: many(eventDjs),
}));

export const eventDjsRelations = relations(eventDjs, ({ one }) => ({
  event: one(events, { fields: [eventDjs.eventId], references: [events.id] }),
  dj: one(djs, { fields: [eventDjs.djId], references: [djs.id] }),
}));

export const organizersRelations = relations(organizers, ({ many }) => ({
  events: many(events),
}));

export const djsRelations = relations(djs, ({ many }) => ({
  lineup: many(eventDjs),
}));

export const revenuesRelations = relations(revenues, ({ one }) => ({
  openingDay: one(openingDays, { fields: [revenues.openingDayId], references: [openingDays.id] }),
}));

export const guestCountsRelations = relations(guestCounts, ({ one }) => ({
  openingDay: one(openingDays, {
    fields: [guestCounts.openingDayId],
    references: [openingDays.id],
  }),
}));

export const cashCountsRelations = relations(cashCounts, ({ one }) => ({
  openingDay: one(openingDays, {
    fields: [cashCounts.openingDayId],
    references: [openingDays.id],
  }),
}));

export const nightReportsRelations = relations(nightReports, ({ one }) => ({
  openingDay: one(openingDays, {
    fields: [nightReports.openingDayId],
    references: [openingDays.id],
  }),
}));

export const usersRelations = relations(users, ({ many }) => ({
  createdOpeningDays: many(openingDays, { relationName: "opening_day_created_by" }),
  closedOpeningDays: many(openingDays, { relationName: "opening_day_closed_by" }),
}));
