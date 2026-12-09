"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { EmptyList, ErrorState, Forbidden, Loading } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { formatCount, formatDate, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

// An evening's history (US-06, FR-030, FR-031, T124): who registered and corrected what and
// when, newest first, with old → new value. Changes elsewhere in the month that affect the
// share of fixed costs are included and marked. Only the manager sees it.

type HistoryEntry = components["schemas"]["HistoryEntry"];

const PAGE_SIZE = 50;

const ACTION_LABELS: Record<HistoryEntry["action"], string> = {
  create: "Oprettet",
  update: "Rettet",
  delete: "Slettet",
  close: "Afsluttet",
};

/** Old → new for a correction; the value for a creation; what was deleted for a deletion. */
function Change({ entry }: { entry: HistoryEntry }) {
  if (entry.action === "update" || entry.action === "close") {
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="sr-only">Fra</span>
        <span className="min-w-0 break-words text-muted-foreground">{entry.oldText}</span>
        <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="sr-only">til</span>
        <span className="min-w-0 break-words font-medium">{entry.newText}</span>
      </p>
    );
  }
  if (entry.action === "delete") {
    return <p className="min-w-0 break-words text-muted-foreground">{entry.oldText}</p>;
  }
  return <p className="min-w-0 break-words">{entry.newText}</p>;
}

function Entry({ entry }: { entry: HistoryEntry }) {
  const who = entry.user ? (entry.user.displayName ?? entry.user.username) : "Systemet";
  return (
    <li className="grid gap-1.5 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <time dateTime={entry.occurredAt}>{formatTimestamp(entry.occurredAt)}</time>
        <span aria-hidden>·</span>
        <span className="min-w-0 break-words">{who}</span>
        <Badge variant={entry.action === "update" ? "secondary" : "outline"}>{ACTION_LABELS[entry.action]}</Badge>
      </div>
      <p className="min-w-0 break-words font-medium">
        {entry.fieldLabel ? `${entry.subject} · ${entry.fieldLabel}` : entry.subject}
      </p>
      <Change entry={entry} />
      {entry.affectsMonth ? (
        <Badge variant="outline" className="h-auto whitespace-normal text-left">
          Påvirker månedens andel af faste udgifter
        </Badge>
      ) : null}
    </li>
  );
}

export default function HistoryPage() {
  const { dato } = useParams<{ dato: string }>();
  const { data: user } = useCurrentUser();
  const [offset, setOffset] = useState(0);
  const isManager = user?.role === "manager";

  const history = useQuery({
    queryKey: ["history", dato, offset],
    queryFn: () =>
      unwrap(
        api.GET("/opening-days/{date}/history", {
          params: { path: { date: dato }, query: { limit: PAGE_SIZE, offset } },
        }),
      ),
    enabled: isManager,
    // Always the newest entries when the page is opened.
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

  if (!user) return <Loading />;
  if (!isManager) return <Forbidden />;

  const data = history.data;
  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold">Historik {formatDate(dato)}</h1>
        <Link href={`/aftener/${dato}`} className={cn(buttonVariants({ variant: "ghost" }), "h-11 ml-auto")}>
          Til aftenens side
        </Link>
      </header>
      <p className="text-muted-foreground">
        Hvem der har registreret og rettet aftenens tal og hvornår, nyeste først. Ændringer i samme måned, der
        påvirker andelen af faste udgifter, er med og markeret.
      </p>

      {history.isPending ? (
        <Loading />
      ) : !data ? (
        <ErrorState error={history.error} onRetry={() => history.refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyList>Ingen historik endnu.</EmptyList>
      ) : (
        <Card>
          <CardContent className="grid gap-4">
            <ol aria-label="Historik" className={cn("grid", history.isPlaceholderData && "opacity-60")}>
              {data.items.map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ol>
            {data.total > PAGE_SIZE ? (
              <nav aria-label="Sider i historikken" className="flex flex-wrap items-center gap-2">
                <p className="mr-auto text-sm text-muted-foreground">
                  Viser {formatCount(offset + 1)}–{formatCount(offset + data.items.length)} af {formatCount(data.total)}
                </p>
                <Button
                  variant="outline"
                  className="h-11"
                  disabled={offset === 0 || history.isPlaceholderData}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Nyere
                </Button>
                <Button
                  variant="outline"
                  className="h-11"
                  disabled={offset + PAGE_SIZE >= data.total || history.isPlaceholderData}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Ældre
                </Button>
              </nav>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
