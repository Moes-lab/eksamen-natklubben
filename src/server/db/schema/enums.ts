import "server-only";
import { pgEnum } from "drizzle-orm/pg-core";

// All enums from data-model.md, Enums.
export const role = pgEnum("role", ["manager", "shift_manager", "booker"]);

export const openingDayStatus = pgEnum("opening_day_status", ["planned", "closed"]);

export const specialCondition = pgEnum("special_condition", [
  "school_holiday",
  "public_holiday",
  "private_event",
  "other",
]);

export const eventType = pgEnum("event_type", ["club_night", "early_event", "concert", "other"]);

export const djOrigin = pgEnum("dj_origin", ["local", "international"]);

export const revenueSource = pgEnum("revenue_source", [
  "entrance",
  "main_bar",
  "backyard",
  "wardrobe",
]);

// "Not registered" is the absence of a row, so it is not a database value.
export const revenueStatus = pgEnum("revenue_status", ["registered", "closed", "missing"]);

export const expenseGroup = pgEnum("expense_group", ["artist", "staff", "bar", "other", "fixed"]);

export const goalMetric = pgEnum("goal_metric", ["paying_guests", "contribution", "full_result"]);

export const auditAction = pgEnum("audit_action", ["create", "update", "delete", "close"]);

export type Role = (typeof role.enumValues)[number];
export type OpeningDayStatus = (typeof openingDayStatus.enumValues)[number];
export type SpecialCondition = (typeof specialCondition.enumValues)[number];
export type EventType = (typeof eventType.enumValues)[number];
export type DjOrigin = (typeof djOrigin.enumValues)[number];
export type RevenueSource = (typeof revenueSource.enumValues)[number];
export type RevenueStatus = (typeof revenueStatus.enumValues)[number];
export type ExpenseGroup = (typeof expenseGroup.enumValues)[number];
export type AuditAction = (typeof auditAction.enumValues)[number];
