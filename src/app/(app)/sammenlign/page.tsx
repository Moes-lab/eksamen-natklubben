"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  CheckboxField,
  DateField,
  PeriodMessage,
  dateParam,
  idParam,
  periodError,
  useUrlParams,
} from "@/components/filters";
import { NativeSelect } from "@/components/forms/native-select";
import { MissingValue } from "@/components/missing-value";
import { Money } from "@/components/money";
import { EmptyList, Forbidden, Loading, ReportError } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { addDays, driftsdato } from "@/lib/driftsdato";
import {
  EVENT_TYPE_LABELS,
  SPECIAL_CONDITION_LABELS,
  WEEKDAYS,
  capitalize,
  formatCount,
  formatDate,
  weekdayName,
} from "@/lib/format";
import { cn } from "@/lib/utils";

// Compare evenings side by side (US-24, FR-026, FR-028): the same weekday in a period and/or
// the same organizer, with guests, entrance, bar sales and bar sales per guest. Evenings with
// special conditions can be left out. Manager and booker only (contracts/README.md).

type CompareNight = components["schemas"]["CompareNight"];

/** Without a period in the URL, the comparison covers the last 90 days. */
const DEFAULT_DAYS = 90;

type Filters = {
  from: string;
  to: string;
  weekday: number | null;
  organizerId: number | null;
  excludeSpecial: boolean;
};

function readFilters(params: { get(name: string): string | null }, today: string): Filters {
  const weekday = Number(params.get("weekday"));
  return {
    from: dateParam(params.get("from")) ?? addDays(today, -DEFAULT_DAYS),
    to: dateParam(params.get("to")) ?? today,
    weekday: Number.isInteger(weekday) && weekday >= 1 && weekday <= 7 ? weekday : null,
    organizerId: idParam(params.get("organizerId")),
    excludeSpecial: params.get("excludeSpecial") === "true",
  };
}

export default function ComparePage() {
  const { data: user } = useCurrentUser();
  if (!user) return <Loading />;
  if (user.role !== "manager" && user.role !== "booker") return <Forbidden />;
  // useSearchParams needs a Suspense boundary around it for the build.
  return (
    <Suspense fallback={<Loading />}>
      <Compare />
    </Suspense>
  );
}

function Compare() {
  const [params, setParams] = useUrlParams();
  const filters = readFilters(params, driftsdato());
  const invalidPeriod = periodError(filters.from, filters.to);
  const chosen = filters.weekday !== null || filters.organizerId !== null;

  const organizers = useQuery({
    queryKey: ["organizers"],
    queryFn: () => unwrap(api.GET("/organizers", { params: { query: {} } })),
  });
  const report = useQuery({
    queryKey: ["compare", filters],
    enabled: chosen && invalidPeriod === null,
    queryFn: () =>
      unwrap(
        api.GET("/reports/compare", {
          params: {
            query: {
              from: filters.from,
              to: filters.to,
              weekday: filters.weekday ?? undefined,
              organizerId: filters.organizerId ?? undefined,
              excludeSpecial: filters.excludeSpecial || undefined,
            },
          },
        }),
      ),
    // Keep the last comparison on screen (dimmed) while a new one loads.
    placeholderData: keepPreviousData,
    // The figures are read on every visit, so new registrations count at once.
    staleTime: 0,
  });

  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">Sammenlign aftener</h1>
        <p className="text-muted-foreground">
          Aftener på samme ugedag eller med samme arrangør side om side. Den ældste aften står først.
        </p>
      </header>

      <section
        aria-label="Filtre"
        className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <DateField
          id="compare-from"
          label="Fra"
          required
          value={filters.from}
          invalid={invalidPeriod !== null}
          onChange={(from) => setParams({ from })}
        />
        <DateField
          id="compare-to"
          label="Til"
          required
          value={filters.to}
          invalid={invalidPeriod !== null}
          onChange={(to) => setParams({ to })}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="compare-weekday">Ugedag</Label>
          <NativeSelect
            id="compare-weekday"
            value={filters.weekday ?? ""}
            onChange={(e) => setParams({ weekday: e.target.value || null })}
          >
            <option value="">Alle ugedage</option>
            {WEEKDAYS.map((name, i) => (
              <option key={name} value={i + 1}>
                {capitalize(name)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="compare-organizer">Arrangør</Label>
          <NativeSelect
            id="compare-organizer"
            value={filters.organizerId ?? ""}
            onChange={(e) => setParams({ organizerId: e.target.value || null })}
          >
            <option value="">Alle arrangører</option>
            {(organizers.data ?? []).map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <CheckboxField
          label="Udelad særlige forhold"
          checked={filters.excludeSpecial}
          onChange={(checked) => setParams({ excludeSpecial: checked ? "true" : null })}
        />
        <div className="col-span-full empty:hidden">
          <PeriodMessage message={invalidPeriod} />
        </div>
      </section>

      {invalidPeriod ? null : !chosen ? (
        <p className="text-sm text-muted-foreground">Vælg en ugedag eller en arrangør for at sammenligne.</p>
      ) : report.isPending ? (
        <Loading />
      ) : report.isError ? (
        <ReportError error={report.error} onRetry={() => report.refetch()} />
      ) : report.data.nights.length === 0 ? (
        <Card>
          <EmptyList>Ingen aftener fundet.</EmptyList>
        </Card>
      ) : (
        <Card
          aria-busy={report.isFetching}
          className={cn("transition-opacity", report.isPlaceholderData && "opacity-60")}
        >
          <CardHeader>
            <CardTitle>
              {report.data.nights.length === 1 ? "1 aften" : `${formatCount(report.data.nights.length)} aftener`}
            </CardTitle>
            <CardDescription>
              Barsalg er indebar og udebar. Bar pr. gæst er barsalget delt med gæstetallet og står som
              &quot;mangler&quot;, når gæstetal eller barsalg ikke er registreret.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CompareTable nights={report.data.nights} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Count({ value }: { value: number | null }) {
  return <MissingValue value={value}>{value === null ? null : formatCount(value)}</MissingValue>;
}

// The headings may wrap, so all the figures fit side by side on a laptop screen.
function Heading({ children, numeric = false }: { children: ReactNode; numeric?: boolean }) {
  return <TableHead className={cn("whitespace-normal", numeric && "text-right")}>{children}</TableHead>;
}

function CompareTable({ nights }: { nights: CompareNight[] }) {
  return (
    <Table aria-label="Aftener side om side">
      <TableHeader>
        <TableRow>
          <Heading>Aften</Heading>
          <Heading>Events</Heading>
          <Heading numeric>Betalende gæster</Heading>
          <Heading numeric>Gæster i alt</Heading>
          <Heading numeric>Entré</Heading>
          <Heading numeric>Barsalg</Heading>
          <Heading numeric>Bar pr. betalende gæst</Heading>
          <Heading numeric>Bar pr. gæst</Heading>
        </TableRow>
      </TableHeader>
      <TableBody>
        {nights.map((n) => (
          <TableRow key={n.date}>
            <TableCell>
              <div className="grid justify-items-start gap-1">
                <Link href={`/aftener/${n.date}`} className="font-medium underline-offset-4 hover:underline">
                  {formatDate(n.date)}
                </Link>
                <span className="text-xs text-muted-foreground">{capitalize(weekdayName(n.weekday))}</span>
                {/* The marking is shown wherever the evening is shown (FR-006, US-25). */}
                {n.specialCondition ? (
                  <Badge variant="secondary">{SPECIAL_CONDITION_LABELS[n.specialCondition]}</Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="min-w-40 whitespace-normal">
              <ul className="grid gap-0.5">
                {n.events.map((e) => (
                  <li key={e.id}>
                    {e.name}{" "}
                    <span className="text-xs text-muted-foreground">
                      · {EVENT_TYPE_LABELS[e.type]}
                      {e.organizer ? ` · ${e.organizer.name}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              <Count value={n.payingGuests} />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              <Count value={n.totalGuests} />
            </TableCell>
            <TableCell className="text-right">
              <Money ore={n.entranceOre} />
            </TableCell>
            <TableCell className="text-right">
              <Money ore={n.barOre} />
            </TableCell>
            <TableCell className="text-right" data-testid="compare-bar-per-paying-guest">
              <Money ore={n.barPerPayingGuestOre} />
            </TableCell>
            <TableCell className="text-right" data-testid="compare-bar-per-guest">
              <Money ore={n.barPerGuestOre} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
