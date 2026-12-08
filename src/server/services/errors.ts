import "server-only";

// Domain errors without HTTP knowledge. The controller layer maps them to
// application/problem+json (src/app/api/[[...route]]/_middleware/problem.ts).

export abstract class DomainError extends Error {
  abstract readonly kind: string;
}

export class UnauthenticatedError extends DomainError {
  readonly kind = "unauthenticated";
  constructor(message = "Du er ikke logget ind.") {
    super(message);
  }
}

export class ForbiddenError extends DomainError {
  readonly kind = "forbidden";
  constructor(message = "Din rolle har ikke adgang til dette.") {
    super(message);
  }
}

export class NotFoundError extends DomainError {
  readonly kind = "not_found";
  constructor(message = "Findes ikke.") {
    super(message);
  }
}

export type MissingItem = {
  code:
    | "revenue_not_registered"
    | "revenue_missing"
    | "guest_counts_incomplete"
    | "cash_count_incomplete"
    | "night_report_incomplete"
    | "no_event"
    | "no_staff_expense"
    | "fixed_costs_not_registered";
  label: string;
  source?: "entrance" | "main_bar" | "backyard" | "wardrobe";
  blocksClosing: boolean;
};

export class ConflictError extends DomainError {
  readonly kind = "conflict";
  constructor(
    message: string,
    readonly missing?: MissingItem[],
  ) {
    super(message);
  }
}

export type FieldError = { path: string; message: string };

export class ValidationError extends DomainError {
  readonly kind = "validation";
  constructor(
    readonly errors: FieldError[],
    message = "Ugyldige værdier",
  ) {
    super(message);
  }
}

export class LockedError extends DomainError {
  readonly kind = "locked";
  constructor(
    readonly retryAfterSeconds: number,
    message = "For mange forkerte forsøg. Prøv igen senere.",
  ) {
    super(message);
  }
}
