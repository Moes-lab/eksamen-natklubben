import { ApiError } from "./client";

/** Field errors from a 422 problem+json, keyed by the field path (e.g. "amountOre"). */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(error.errors.map((e) => [e.path, e.message]));
}

/** A readable message for a failed save: the server's title, or a generic one. */
export function saveErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.title : "Kunne ikke gemme. Tjek forbindelsen og prøv igen.";
}
