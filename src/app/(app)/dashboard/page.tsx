"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { DownloadIcon } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { KpiCards } from "@/components/charts/kpi-cards";
import { ResultLine } from "@/components/charts/result-line";
import { RevenueExpenseBar } from "@/components/charts/revenue-expense-bar";
import { DayTable } from "@/components/day-table";
import { useUrlParams } from "@/components/filters";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyList, Forbidden, Loading, ReportError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { driftsdato } from "@/lib/driftsdato";
import { EVENT_TYPE_LABELS, capitalize, formatDate, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";

// The management dashboard (US-03, US-11, FR-021, FR-022): KPI cards, charts and the table of
// opening days – all from one call to GET /reports/period (research R-12), so they always
// show the same numbers. The filters live in the URL, so a view can be bookmarked. A month's
// figures can be exported for the accounts (US-10, FR-033).

type EventType = components["schemas"]["EventType"];
type FilterKey = "from" | "to" | "eventType" | "organizerId" | "q" | "excludeSpecial";
type Changes = Partial<Record<FilterKey, string | null>>;

type Filters = {
  from: string;
  to: string;
  eventType: EventType | null;
  organizerId: number | null;
  q: string;
  excludeSpecial: boolean;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH = /^\d{4}-\d{2}$/;
const EVENT_TYPES = Object.keys(EVENT_TYPE_LABELS) as EventType[];
/** How long the file's object URL lives: long enough for the browser to start the download. */
const DOWNLOAD_URL_LIFETIME_MS = 40_000;
/** Search on the event name when the typing pauses this long. */
const SEARCH_DELAY_MS = 300;

/** The current month by business date, e.g. 2026-12-01 – 2026-12-31 (the default period). */
function currentMonth(): { from: string; to: string } {
  const today = driftsdato();
  const [year, month] = today.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = today.slice(0, 7);
  return { from: `${prefix}-01`, to: `${prefix}-${String(lastDay).padStart(2, "0")}` };
}

function isEventType(value: string | null): value is EventType {
  return value !== null && (EVENT_TYPES as string[]).includes(value);
}

function readFilters(params: { get(name: string): string | null }): Filters {
  const month = currentMonth();
  const from = params.get("from");
  const to = params.get("to");
  const eventType = params.get("eventType");
  const organizerId = Number(params.get("organizerId"));
  return {
    from: from && ISO_DATE.test(from) ? from : month.from,
    to: to && ISO_DATE.test(to) ? to : month.to,
    eventType: isEventType(eventType) ? eventType : null,
    organizerId: Number.isSafeInteger(organizerId) && organizerId > 0 ? organizerId : null,
    q: params.get("q")?.trim() ?? "",
    excludeSpecial: params.get("excludeSpecial") === "true",
  };
}

export default function DashboardPage() {
  const { data: user } = useCurrentUser();
  if (!user) return <Loading />;
  // The dashboard and GET /reports/period are for the manager only (contracts/README.md).
  if (user.role !== "manager") return <Forbidden />;
  // useSearchParams needs a Suspense boundary around it for the build.
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}

function Dashboard() {
  // The same URL filters as the search and the comparison: a change shows at once, and two
  // quick changes in a row both count.
  const [searchParams, setParams] = useUrlParams();
  const filters = readFilters(searchParams);

  const report = useQuery({
    queryKey: ["period-report", filters],
    queryFn: () =>
      unwrap(
        api.GET("/reports/period", {
          params: {
            query: {
              from: filters.from,
              to: filters.to,
              eventType: filters.eventType ?? undefined,
              organizerId: filters.organizerId ?? undefined,
              q: filters.q === "" ? undefined : filters.q,
              excludeSpecial: filters.excludeSpecial ? true : undefined,
            },
          },
        }),
      ),
    // Keep the last result on screen (dimmed) while a new filter loads – no skeleton flash.
    placeholderData: keepPreviousData,
    // The figures are read on every visit (research R-13).
    staleTime: 0,
    // A manager can keep the dashboard open while staff register the evening in another session.
    refetchInterval: 10_000,
  });

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-muted-foreground">
            {formatDate(filters.from)} – {formatDate(filters.to)}
          </p>
        </div>
        {/* Starts at the period's month; a new period starts it again. */}
        <MonthExport key={filters.from.slice(0, 7)} initialMonth={filters.from.slice(0, 7)} />
      </header>

      <FilterBar filters={filters} onChange={setParams} />

      {report.isPending ? (
        <Loading label="Henter perioden…" />
      ) : report.isError ? (
        <ReportError error={report.error} onRetry={() => report.refetch()} />
      ) : (
        <div
          aria-busy={report.isFetching}
          className={cn("grid gap-4 transition-opacity", report.isPlaceholderData && "opacity-60")}
        >
          <KpiCards totals={report.data.totals} />
          {report.data.days.length === 0 ? (
            <Card>
              <EmptyList>Ingen åbningsdage i perioden med de valgte filtre.</EmptyList>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Omsætning og udgifter</CardTitle>
                    <CardDescription>
                      Entré, bar og garderobe mod aftenens udgifter og andelen af de faste udgifter pr. åbningsdag.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <RevenueExpenseBar days={report.data.days} />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Dækningsbidrag og fuldt resultat</CardTitle>
                    <CardDescription>Pr. åbningsdag over perioden. Tallene står også i tabellen.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResultLine days={report.data.days} />
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardHeader>
                  <CardTitle>Åbningsdage</CardTitle>
                </CardHeader>
                <CardContent>
                  <DayTable days={report.data.days} totals={report.data.totals} />
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---- Export of a month (US-10, FR-033)

function exportErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Kunne ikke hente udtrækket. Tjek forbindelsen og prøv igen.";
  return error.errors[0]?.message ?? error.title;
}

/**
 * Downloads the month as natklubben-YYYY-MM.csv: one line per opening day and a total line that
 * matches the dashboard's totals for the month. The server builds the file.
 */
function MonthExport({ initialMonth }: { initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth);
  const download = useMutation({
    mutationFn: async (yearMonth: string) => {
      const file = await unwrap(
        api.GET("/reports/monthly-export", { params: { query: { month: yearMonth } }, parseAs: "blob" }),
      );
      return { file, yearMonth };
    },
    onSuccess: ({ file, yearMonth }) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `natklubben-${yearMonth}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
      toast.success(`${capitalize(formatMonth(yearMonth))} er hentet som ${link.download}.`);
    },
    onError: (error) => toast.error(exportErrorMessage(error)),
  });

  return (
    <form
      aria-label="Eksportér måned"
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        download.mutate(month);
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="export-month">Måned</Label>
        <Input
          id="export-month"
          type="month"
          required
          className="h-11 text-base"
          value={month}
          // A cleared field keeps the month it had; only a whole month changes it.
          onChange={(e) => {
            if (YEAR_MONTH.test(e.target.value)) setMonth(e.target.value);
          }}
        />
      </div>
      <Button type="submit" variant="outline" className="h-11" disabled={download.isPending}>
        <DownloadIcon aria-hidden /> {download.isPending ? "Henter…" : "Eksportér måned"}
      </Button>
    </form>
  );
}

// ---- Filters: one row above everything they scope

function FilterBar({ filters, onChange }: { filters: Filters; onChange: (changes: Changes) => void }) {
  const organizers = useQuery({
    queryKey: ["organizers"],
    queryFn: () => unwrap(api.GET("/organizers", { params: { query: {} } })),
  });

  return (
    <section
      aria-label="Filtre"
      className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
    >
      <DateField id="filter-from" label="Fra" value={filters.from} onChange={(from) => onChange({ from })} />
      <DateField id="filter-to" label="Til" value={filters.to} onChange={(to) => onChange({ to })} />
      <div className="grid gap-1.5">
        <Label htmlFor="filter-event-type">Eventtype</Label>
        <NativeSelect
          id="filter-event-type"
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
      <div className="grid gap-1.5">
        <Label htmlFor="filter-organizer">Arrangør</Label>
        <NativeSelect
          id="filter-organizer"
          value={filters.organizerId ?? ""}
          onChange={(e) => onChange({ organizerId: e.target.value || null })}
        >
          <option value="">Alle arrangører</option>
          {(organizers.data ?? []).map((organizer) => (
            <option key={organizer.id} value={organizer.id}>
              {organizer.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <EventNameFilter value={filters.q} onChange={onChange} />
      <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={filters.excludeSpecial}
          onChange={(e) => onChange({ excludeSpecial: e.target.checked ? "true" : null })}
        />
        Udelad særlige forhold
      </label>
    </section>
  );
}

function DateField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (date: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        required
        className="h-11 text-base"
        value={value}
        // A cleared field keeps the period it had; only a whole date changes it.
        onChange={(e) => {
          if (ISO_DATE.test(e.target.value)) onChange(e.target.value);
        }}
      />
    </div>
  );
}

function EventNameFilter({ value, onChange }: { value: string; onChange: (changes: Changes) => void }) {
  const [text, setText] = useState(value);

  useEffect(() => {
    const q = text.trim();
    if (q === value) return;
    const timer = window.setTimeout(() => onChange({ q: q === "" ? null : q }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, value, onChange]);

  return (
    <div className="grid gap-1.5">
      <Label htmlFor="filter-q">Eventnavn</Label>
      <Input
        id="filter-q"
        type="search"
        className="h-11 text-base"
        maxLength={120}
        placeholder="Del af navnet"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}
