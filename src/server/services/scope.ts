import "server-only";
import { driftsdato } from "@/lib/driftsdato";
import type { Role } from "@/server/repositories/user.repository";
import { ForbiddenError } from "./errors";

// Data scope per role (contracts/README.md, research R-08). Route roles (x-roles) are
// checked in the controller layer; these are the rules that depend on the data.

export type DayAction =
  /** Read the day and its registrations */
  | "read"
  /** Create a day on this date */
  | "create"
  /** Change the day's fields or its events */
  | "update"
  /** Change only the special conditions (booker may do this also on closed days) */
  | "update_special"
  /** Delete the day */
  | "delete";

export type ScopeUser = { role: Role };
export type ScopeDay = { date: string; status: "planned" | "closed" };

const OUTSIDE_SCOPE = "Aftenen ligger uden for det, din rolle har adgang til.";
const CLOSED = "Aftenen er afsluttet. Kun en manager kan ændre den.";

/** Shift manager scope: status planned and date ≤ driftsdato. */
export function inShiftManagerScope(day: ScopeDay, now = new Date()): boolean {
  return day.status === "planned" && day.date <= driftsdato(now);
}

/** Throws ForbiddenError if the user may not do `action` on `day`. */
export function assertDayAccess(
  user: ScopeUser,
  day: ScopeDay,
  action: DayAction,
  now = new Date(),
): void {
  switch (user.role) {
    case "manager":
      return;

    case "shift_manager":
      if (action === "delete") throw new ForbiddenError();
      if (action === "create") {
        // Assumption from clarify Q2: the shift manager may create the evening for the
        // driftsdato or earlier if the booker has not.
        if (day.date > driftsdato(now)) throw new ForbiddenError(OUTSIDE_SCOPE);
        return;
      }
      if (!inShiftManagerScope(day, now)) {
        throw new ForbiddenError(day.status === "closed" ? CLOSED : OUTSIDE_SCOPE);
      }
      return;

    case "booker":
      if (action === "read" || action === "create" || action === "update_special") return;
      // Other changes only while the day is planned (Å-04).
      if (day.status !== "planned") throw new ForbiddenError(CLOSED);
      return;
  }
}

/** Roles' own filter for lists: shift managers only see days in their scope. */
export function listScope(user: ScopeUser, now = new Date()) {
  return user.role === "shift_manager"
    ? { status: "planned" as const, maxDate: driftsdato(now) }
    : {};
}
