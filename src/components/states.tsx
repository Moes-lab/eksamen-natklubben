import { Loader2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";

export const DB_UNAVAILABLE_MESSAGE = "Databasen svarer ikke lige nu. Prøv igen om lidt.";

export function Loading({ label = "Indlæser…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 p-6 text-muted-foreground">
      <Loader2Icon className="size-4 animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function EmptyList({ children = "Ingen resultater." }: { children?: ReactNode }) {
  return <p className="p-6 text-center text-muted-foreground">{children}</p>;
}

/** No access. `message` says why, e.g. the server's reason for a 403. */
export function Forbidden({ message = "Din rolle har ikke adgang til denne side." }: { message?: string }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Ingen adgang</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function Unavailable({ onRetry }: { onRetry?: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{DB_UNAVAILABLE_MESSAGE}</AlertTitle>
      {onRetry ? (
        <AlertDescription>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Prøv igen
          </Button>
        </AlertDescription>
      ) : null}
    </Alert>
  );
}

/** Picks the right message for a failed request: 403, 503 or the server's own title. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (error instanceof ApiError) {
    // The server says why, e.g. "Aftenen er afsluttet. Kun en manager kan ændre den."
    if (error.status === 403) return <Forbidden message={error.title || undefined} />;
    if (error.status === 503) return <Unavailable onRetry={onRetry} />;
  }
  const title =
    error instanceof ApiError ? error.title : "Kunne ikke hente data. Tjek forbindelsen og prøv igen.";
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      {onRetry ? (
        <AlertDescription>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Prøv igen
          </Button>
        </AlertDescription>
      ) : null}
    </Alert>
  );
}

/** A report that failed: a period the API refuses (422, e.g. too long) lists the reasons. */
export function ReportError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (error instanceof ApiError && error.status === 422) {
    const messages = error.errors.length > 0 ? error.errors.map((e) => e.message) : [error.title];
    return (
      <Alert variant="destructive">
        <AlertTitle>Perioden kan ikke vises</AlertTitle>
        <AlertDescription>
          <ul className="list-disc pl-5">
            {[...new Set(messages)].map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
    );
  }
  return <ErrorState error={error} onRetry={onRetry} />;
}
