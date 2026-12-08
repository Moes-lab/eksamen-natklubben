"use client";

import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { FileWarningIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import {
  DateField,
  PeriodMessage,
  SearchField,
  dateParam,
  idParam,
  periodError,
  useUrlParams,
  type ParamChanges,
} from "@/components/filters";
import { NativeSelect } from "@/components/forms/native-select";
import { MissingValue } from "@/components/missing-value";
import { EmptyList, ErrorState, Loading } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { driftsdato } from "@/lib/driftsdato";
import {
  EVENT_TYPE_LABELS,
  SPECIAL_CONDITION_LABELS,
  capitalize,
  formatCount,
  formatDate,
  weekdayName,
} from "@/lib/format";
import { cn } from "@/lib/utils";

// Search in opening days and night reports (US-21, FR-023, SC-011): on a date or a period,
// organizer, DJ, event name and event type, newest first. Each evening links to its page with
// the figures and the night report (US-22). The filters live in the URL.

type EventType = components["schemas"]["EventType"];
type Summary = components["schemas"]["OpeningDaySummary"];

const PAGE_SIZE = 50;
const EVENT_TYPES = Object.keys(EVENT_TYPE_LABELS) as EventType[];

type Filters = {
  from: string | null;
  to: string | null;
  organizerId: number | null;
  djId: number | null;
  eventType: EventType | null;
  q: string;
};

const NO_FILTERS: Record<keyof Filters, null> = {
  from: null,
  to: null,
  organizerId: null,
  djId: null,
  eventType: null,
  q: null,
};

function readFilters(params: { get(name: string): string | null }): Filters {
  const eventType = params.get("eventType");
  return {
    from: dateParam(params.get("from")),
    to: dateParam(params.get("to")),
    organizerId: idParam(params.get("organizerId")),
    djId: idParam(params.get("djId")),
    eventType: eventType && (EVENT_TYPES as string[]).includes(eventType) ? (eventType as EventType) : null,
    q: params.get("q")?.trim() ?? "",
  };
}

function hasFilters(f: Filters): boolean {
  return Boolean(f.from || f.to || f.organizerId || f.djId || f.eventType || f.q);
}

export default function OpeningDaysPage() {
  // useSearchParams needs a Suspense boundary around it for the build.
  return (
    <Suspense fallback={<Loading />}>
      <Search />
    </Suspense>
  );
}

function Search() {
  const [params, setParams] = useUrlParams();
  const filters = readFilters(params);
  const invalidPeriod = periodError(filters.from, filters.to);

  const result = useInfiniteQuery({
    queryKey: ["opening-days", filters],
    enabled: invalidPeriod === null,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/opening-days", {
          params: {
            query: {
              from: filters.from ?? undefined,
              to: filters.to ?? undefined,
              organizerId: filters.organizerId ?? undefined,
              djId: filters.djId ?? undefined,
              eventType: filters.eventType ?? undefined,
              q: filters.q === "" ? undefined : filters.q,
              limit: PAGE_SIZE,
              offset: pageParam,
            },
          },
        }),
      ),
    getNextPageParam: (last) => {
      const next = last.offset + last.items.length;
      return next < last.total ? next : undefined;
    },
    // Keep the last result on screen (dimmed) while a new search loads.
    placeholderData: keepPreviousData,
    // Registrations change guest counts and night reports, so the list is read on every visit.
    staleTime: 0,
  });

  const days = result.data?.pages.flatMap((p) => p.items) ?? [];
  const total = result.data?.pages[0]?.total ?? 0;

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Aftener</h1>
          <p className="text-muted-foreground">Søg i aftener og night reports. Den nyeste aften står først.</p>
        </div>
        <Link href="/aftener/ny" className={cn(buttonVariants({ size: "lg" }), "h-11")}>
          Opret aften
        </Link>
      </header>

      <FilterBar filters={filters} invalidPeriod={invalidPeriod} onChange={setParams} />

      {invalidPeriod ? null : result.isPending ? (
        <Loading label="Søger…" />
      ) : result.isError ? (
        <ErrorState error={result.error} onRetry={() => result.refetch()} />
      ) : days.length === 0 ? (
        <Card>
          <EmptyList>Ingen aftener fundet.</EmptyList>
        </Card>
      ) : (
        <section
          aria-label="Søgeresultat"
          aria-busy={result.isFetching}
          className={cn("grid gap-3 transition-opacity", result.isPlaceholderData && "opacity-60")}
        >
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {total === 1 ? "1 aften" : `${formatCount(total)} aftener`}
            {days.length < total ? ` · viser ${formatCount(days.length)}` : null}
          </p>
          <ul className="grid gap-2">
            {days.map((day) => (
              <DayItem key={day.date} day={day} />
            ))}
          </ul>
          {result.hasNextPage ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11 justify-self-center"
              disabled={result.isFetchingNextPage}
              onClick={() => result.fetchNextPage()}
            >
              {result.isFetchingNextPage ? "Henter…" : "Vis flere aftener"}
            </Button>
          ) : null}
        </section>
      )}
    </div>
  );
}

function DayItem({ day }: { day: Summary }) {
  // Only an evening that has begun can lack its night report.
  const reportMissing = !day.nightReportExists && day.date <= driftsdato();
  return (
    <li>
      <Link
        href={`/aftener/${day.date}`}
        className="grid gap-2 rounded-xl border border-border p-3 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">
            {capitalize(weekdayName(day.weekday))} {formatDate(day.date)}
          </span>
          <Badge variant={day.status === "closed" ? "secondary" : "outline"}>
            {day.status === "closed" ? "Afsluttet" : "Planlagt"}
          </Badge>
          {day.specialCondition ? (
            <Badge variant="secondary">{SPECIAL_CONDITION_LABELS[day.specialCondition]}</Badge>
          ) : null}
          {reportMissing ? (
            <Badge variant="outline">
              <FileWarningIcon aria-hidden />
              Night report mangler
            </Badge>
          ) : null}
        </span>
        {day.events.length === 0 ? (
          <span className="text-sm text-muted-foreground">Ingen events</span>
        ) : (
          <ul className="grid gap-1 text-sm">
            {day.events.map((event) => (
              <li key={event.id}>
                <span className="font-medium">{event.name}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {EVENT_TYPE_LABELS[event.type]}
                  {event.organizer ? ` · ${event.organizer.name}` : ""}
                </span>
                {event.djs.length > 0 ? (
                  <span className="block text-muted-foreground">
                    Lineup: {event.djs.map((dj) => dj.name).join(", ")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <span className="text-sm">
          <span className="text-muted-foreground">Betalende gæster: </span>
          <MissingValue value={day.payingGuests}>
            {day.payingGuests === null ? null : formatCount(day.payingGuests)}
          </MissingValue>
          <span className="text-muted-foreground"> · Gæster i alt: </span>
          <MissingValue value={day.totalGuests}>
            {day.totalGuests === null ? null : formatCount(day.totalGuests)}
          </MissingValue>
        </span>
      </Link>
    </li>
  );
}

function FilterBar({
  filters,
  invalidPeriod,
  onChange,
}: {
  filters: Filters;
  invalidPeriod: string | null;
  onChange: (changes: ParamChanges) => void;
}) {
  const organizers = useQuery({
    queryKey: ["organizers"],
    queryFn: () => unwrap(api.GET("/organizers", { params: { query: {} } })),
  });
  const djs = useQuery({
    queryKey: ["djs"],
    queryFn: () => unwrap(api.GET("/djs", { params: { query: {} } })),
  });

  return (
    <section
      aria-label="Søg i aftener"
      className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
    >
      <DateField
        id="search-from"
        label="Fra"
        value={filters.from ?? ""}
        invalid={invalidPeriod !== null}
        onChange={(from) => onChange({ from })}
      />
      <DateField
        id="search-to"
        label="Til"
        value={filters.to ?? ""}
        invalid={invalidPeriod !== null}
        onChange={(to) => onChange({ to })}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="search-organizer">Arrangør</Label>
        <NativeSelect
          id="search-organizer"
          value={filters.organizerId ?? ""}
          onChange={(e) => onChange({ organizerId: e.target.value || null })}
        >
          <option value="">Alle arrangører</option>
          {(organizers.data ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="search-dj">DJ</Label>
        <NativeSelect
          id="search-dj"
          value={filters.djId ?? ""}
          onChange={(e) => onChange({ djId: e.target.value || null })}
        >
          <option value="">Alle DJs</option>
          {(djs.data ?? []).map((dj) => (
            <option key={dj.id} value={dj.id}>
              {dj.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="search-event-type">Eventtype</Label>
        <NativeSelect
          id="search-event-type"
          value={filters.eventType ?? ""}
          onChange={(e) => onChange({ eventType: e.target.value || null })}
        >
          <option value="">Alle eventtyper</option>
          {EVENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {EVENT_TYPE_LABELS[type]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <SearchField
        id="search-q"
        label="Eventnavn"
        placeholder="Del af navnet"
        value={filters.q}
        onChange={(q) => onChange({ q })}
      />
      <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
        <div className="grid gap-1">
          <PeriodMessage message={invalidPeriod} />
          <p className="text-xs text-muted-foreground">Én bestemt dato: vælg den samme dato i Fra og Til.</p>
        </div>
        {hasFilters(filters) ? (
          <Button variant="ghost" size="sm" onClick={() => onChange(NO_FILTERS)}>
            Nulstil søgningen
          </Button>
        ) : null}
      </div>
    </section>
  );
}
