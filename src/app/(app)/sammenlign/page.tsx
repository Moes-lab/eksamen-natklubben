"use client";

import { keepPreviousData, skipToken, useQuery, type UseQueryResult } from "@tanstack/react-query";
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
  type ParamChanges,
} from "@/components/filters";
import { NativeSelect } from "@/components/forms/native-select";
import { MissingValue } from "@/components/missing-value";
import { Money } from "@/components/money";
import { EmptyList, Forbidden, Loading, ReportError } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  formatOneDecimal,
  formatShare,
  weekdayName,
} from "@/lib/format";
import { formatOre } from "@/lib/money";
import { cn } from "@/lib/utils";

// Compare evenings. Manager and booker compare evenings side by side; the manager also compares a
// weekday before and after a change and reads the basis for staffing (contracts/README.md):
// - Side om side (US-24, FR-026): the same weekday in a period and/or the same organizer, with
//   guests, entrance, bar sales and bar sales per guest.
// - Før/efter (US-04, FR-027): one weekday in two periods, with the number of evenings, average
//   guests, average revenue from entrance and bar, and the entrance prices that applied.
// - Bemanding (US-12, FR-029): the evenings of a weekday or an organizer with guests, bar sales,
//   the staff expense and the staff expense as a share of the revenue.
// Evenings with special conditions can be left out of each (FR-028). The filters live in the URL,
// and the views share the ones that mean the same, so the weekday stays when the view changes.

type CompareNight = components["schemas"]["CompareNight"];
type StaffingNight = components["schemas"]["StaffingNight"];
type PeriodStats = components["schemas"]["PeriodStats"];
type EventBrief = components["schemas"]["EventBrief"];
type SpecialCondition = components["schemas"]["SpecialCondition"];

type SetParams = (changes: ParamChanges) => void;
type ViewProps = { params: URLSearchParams; setParams: SetParams };

const VIEWS = ["side-by-side", "before-after", "staffing"] as const;
type View = (typeof VIEWS)[number];
const DEFAULT_VIEW: View = "side-by-side";

/** Without a period in the URL, side by side and staffing cover the last 90 days. */
const DEFAULT_DAYS = 90;

function viewParam(value: string | null): View {
  return VIEWS.find((view) => view === value) ?? DEFAULT_VIEW;
}

/** An ISO weekday 1–7 from the URL, or null. */
function weekdayParam(value: string | null): number | null {
  const weekday = Number(value);
  return Number.isInteger(weekday) && weekday >= 1 && weekday <= 7 ? weekday : null;
}

/** Side by side and staffing: a period, and a weekday and/or an organizer. */
type Filters = {
  from: string;
  to: string;
  weekday: number | null;
  organizerId: number | null;
  excludeSpecial: boolean;
};

function readFilters(params: URLSearchParams, today: string): Filters {
  return {
    from: dateParam(params.get("from")) ?? addDays(today, -DEFAULT_DAYS),
    to: dateParam(params.get("to")) ?? today,
    weekday: weekdayParam(params.get("weekday")),
    organizerId: idParam(params.get("organizerId")),
    excludeSpecial: params.get("excludeSpecial") === "true",
  };
}

/** The query of /reports/compare and /reports/staffing. */
function compareQuery(filters: Filters) {
  return {
    from: filters.from,
    to: filters.to,
    weekday: filters.weekday ?? undefined,
    organizerId: filters.organizerId ?? undefined,
    excludeSpecial: filters.excludeSpecial || undefined,
  };
}

/** Before/after: one weekday in two periods. */
type BeforeAfterFilters = {
  weekday: number | null;
  beforeFrom: string | null;
  beforeTo: string | null;
  afterFrom: string | null;
  afterTo: string | null;
  excludeSpecial: boolean;
};

type PeriodField = "beforeFrom" | "beforeTo" | "afterFrom" | "afterTo";

function readBeforeAfter(params: URLSearchParams): BeforeAfterFilters {
  return {
    weekday: weekdayParam(params.get("weekday")),
    beforeFrom: dateParam(params.get("beforeFrom")),
    beforeTo: dateParam(params.get("beforeTo")),
    afterFrom: dateParam(params.get("afterFrom")),
    afterTo: dateParam(params.get("afterTo")),
    excludeSpecial: params.get("excludeSpecial") === "true",
  };
}

/**
 * Periods the API refuses, said at the fields instead of asking: a period that ends before it
 * starts, or a period after that does not begin after the period before. The API also limits each
 * period to 366 days; that message comes from the API.
 */
function periodsProblem(f: BeforeAfterFilters): { message: string; fields: PeriodField[] } | null {
  if (periodError(f.beforeFrom, f.beforeTo)) {
    return {
      message: "I perioden før skal til-datoen være samme dag som eller efter fra-datoen.",
      fields: ["beforeFrom", "beforeTo"],
    };
  }
  if (periodError(f.afterFrom, f.afterTo)) {
    return {
      message: "I perioden efter skal til-datoen være samme dag som eller efter fra-datoen.",
      fields: ["afterFrom", "afterTo"],
    };
  }
  if (f.beforeTo && f.afterFrom && f.afterFrom <= f.beforeTo) {
    return { message: "Perioden efter skal begynde efter perioden før.", fields: ["beforeTo", "afterFrom"] };
  }
  return null;
}

/** The query of /reports/before-after once the weekday and both periods are chosen, or null. */
function beforeAfterQuery(f: BeforeAfterFilters) {
  if (f.weekday === null || !f.beforeFrom || !f.beforeTo || !f.afterFrom || !f.afterTo) return null;
  return {
    weekday: f.weekday,
    beforeFrom: f.beforeFrom,
    beforeTo: f.beforeTo,
    afterFrom: f.afterFrom,
    afterTo: f.afterTo,
    excludeSpecial: f.excludeSpecial || undefined,
  };
}

export default function ComparePage() {
  const { data: user } = useCurrentUser();
  if (!user) return <Loading />;
  if (user.role !== "manager" && user.role !== "booker") return <Forbidden />;
  // useSearchParams needs a Suspense boundary around it for the build.
  return (
    <Suspense fallback={<Loading />}>
      <Compare manager={user.role === "manager"} />
    </Suspense>
  );
}

/** A tab's panel takes focus from the tab list, so it shows the focus ring. */
const PANEL_CLASS = "rounded-lg text-base focus-visible:ring-[3px] focus-visible:ring-ring/50";
/** A tab is as tall as its row, not as the whole list, so a second row of tabs fits in the list. */
const TAB_CLASS = "h-auto min-h-9 px-3";

function Compare({ manager }: { manager: boolean }) {
  const [params, setParams] = useUrlParams();

  return (
    <div className="grid gap-2">
      <h1 className="text-2xl font-semibold">Sammenlign aftener</h1>
      {/* Before/after and staffing are the manager's (contracts/README.md). */}
      {manager ? (
        <Tabs
          value={viewParam(params.get("view"))}
          onValueChange={(view) => setParams({ view: view === DEFAULT_VIEW ? null : view })}
          className="gap-4"
        >
          {/* The tabs wrap onto a second row when they do not fit – on a narrow screen with wider
              text spacing – instead of making the page scroll sideways (WCAG 1.4.12). */}
          <TabsList
            aria-label="Visning"
            className="min-h-11 w-full flex-wrap group-data-[orientation=horizontal]/tabs:h-auto sm:w-fit"
          >
            <TabsTrigger value="side-by-side" className={TAB_CLASS}>
              Side om side
            </TabsTrigger>
            <TabsTrigger value="before-after" className={TAB_CLASS}>
              Før/efter
            </TabsTrigger>
            <TabsTrigger value="staffing" className={TAB_CLASS}>
              Bemanding
            </TabsTrigger>
          </TabsList>
          <TabsContent value="side-by-side" className={PANEL_CLASS}>
            <SideBySide params={params} setParams={setParams} />
          </TabsContent>
          <TabsContent value="before-after" className={PANEL_CLASS}>
            <BeforeAfter params={params} setParams={setParams} />
          </TabsContent>
          <TabsContent value="staffing" className={PANEL_CLASS}>
            <Staffing params={params} setParams={setParams} />
          </TabsContent>
        </Tabs>
      ) : (
        <SideBySide params={params} setParams={setParams} />
      )}
    </div>
  );
}

function SideBySide({ params, setParams }: ViewProps) {
  const filters = readFilters(params, driftsdato());
  const invalidPeriod = periodError(filters.from, filters.to);
  const ready = invalidPeriod === null && (filters.weekday !== null || filters.organizerId !== null);

  const report = useQuery({
    queryKey: ["compare", filters],
    enabled: ready,
    queryFn: () => unwrap(api.GET("/reports/compare", { params: { query: compareQuery(filters) } })),
    // Keep the last comparison on screen (dimmed) while a new one loads.
    placeholderData: keepPreviousData,
    // The figures are read on every visit, so new registrations count at once.
    staleTime: 0,
  });

  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        Aftener på samme ugedag eller med samme arrangør side om side. Den ældste aften står først.
      </p>
      <CompareFilters idPrefix="compare" filters={filters} invalidPeriod={invalidPeriod} setParams={setParams} />
      <Report
        report={report}
        ready={ready}
        prompt={invalidPeriod ? null : <Prompt>Vælg en ugedag eller en arrangør for at sammenligne.</Prompt>}
        isEmpty={(data) => data.nights.length === 0}
      >
        {(data) => (
          <>
            <CardHeader>
              <CardTitle>{eveningCount(data.nights.length)}</CardTitle>
              <CardDescription>
                Barsalg er indebar og udebar. Bar pr. gæst er barsalget delt med gæstetallet og står som
                &quot;mangler&quot;, når gæstetal eller barsalg ikke er registreret.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CompareTable nights={data.nights} />
            </CardContent>
          </>
        )}
      </Report>
    </div>
  );
}

function BeforeAfter({ params, setParams }: ViewProps) {
  const filters = readBeforeAfter(params);
  const problem = periodsProblem(filters);
  const query = problem === null ? beforeAfterQuery(filters) : null;

  const report = useQuery({
    queryKey: ["before-after", query],
    queryFn: query === null ? skipToken : () => unwrap(api.GET("/reports/before-after", { params: { query } })),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  const dateField = (field: PeriodField, label: string) => (
    <DateField
      id={`before-after-${field}`}
      label={label}
      value={filters[field] ?? ""}
      invalid={problem?.fields.includes(field) ?? false}
      onChange={(date) => setParams({ [field]: date })}
    />
  );

  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        En ugedag i to perioder, fx før og efter en ændring af entréprisen. Hver periode må højst være 366
        dage.
      </p>
      <section
        aria-label="Filtre"
        className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <WeekdayField
          id="before-after-weekday"
          className="sm:col-span-2 lg:col-span-1"
          placeholder="Vælg ugedag"
          value={filters.weekday}
          setParams={setParams}
        />
        {dateField("beforeFrom", "Før fra")}
        {dateField("beforeTo", "Før til")}
        {dateField("afterFrom", "Efter fra")}
        {dateField("afterTo", "Efter til")}
        <ExcludeSpecialField checked={filters.excludeSpecial} setParams={setParams} />
        <div className="col-span-full empty:hidden">
          <PeriodMessage message={problem?.message ?? null} />
        </div>
      </section>
      <Report
        report={report}
        ready={query !== null}
        prompt={problem ? null : <Prompt>Vælg en ugedag og de to perioder for at sammenligne.</Prompt>}
        isEmpty={(data) => data.before.nightCount === 0 && data.after.nightCount === 0}
      >
        {(data) => (
          <>
            <CardHeader>
              <CardTitle>{capitalize(weekdayName(data.weekday))}e før og efter</CardTitle>
              <CardDescription>
                Et gennemsnit bygger på de aftener i perioden, der har tallet. Omsætning fra entré og bar er
                entré, indebar og udebar. Kommende aftener tæller ikke med.
              </CardDescription>
            </CardHeader>
            {/* Narrow on a wide screen, so each figure stays close to its label. */}
            <CardContent className="max-w-3xl">
              <BeforeAfterTable before={data.before} after={data.after} />
            </CardContent>
          </>
        )}
      </Report>
    </div>
  );
}

function Staffing({ params, setParams }: ViewProps) {
  const filters = readFilters(params, driftsdato());
  const invalidPeriod = periodError(filters.from, filters.to);
  const ready = invalidPeriod === null && (filters.weekday !== null || filters.organizerId !== null);

  const report = useQuery({
    queryKey: ["staffing", filters],
    enabled: ready,
    queryFn: () => unwrap(api.GET("/reports/staffing", { params: { query: compareQuery(filters) } })),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        Tidligere aftener på samme ugedag eller med samme arrangør med gæstetal, barsalg og personaleudgift
        som grundlag for bemanding. Den ældste aften står først.
      </p>
      <CompareFilters idPrefix="staffing" filters={filters} invalidPeriod={invalidPeriod} setParams={setParams} />
      <Report
        report={report}
        ready={ready}
        prompt={invalidPeriod ? null : <Prompt>Vælg en ugedag eller en arrangør for at se aftenerne.</Prompt>}
        isEmpty={(data) => data.nights.length === 0}
      >
        {(data) => (
          <>
            <CardHeader>
              <CardTitle>{eveningCount(data.nights.length)}</CardTitle>
              <CardDescription>
                Barsalg er indebar og udebar. Personaleandelen er personaleudgiften delt med omsætningen i
                alt. Kommende aftener tæller ikke med.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StaffingTable nights={data.nights} />
            </CardContent>
          </>
        )}
      </Report>
    </div>
  );
}

/**
 * A view's figures: `prompt` until the filters are complete and valid, then loading, an error,
 * nothing found, or a card with the figures (dimmed while the next ones load).
 */
function Report<T>({
  report,
  ready,
  prompt,
  isEmpty,
  children,
}: {
  report: UseQueryResult<T>;
  ready: boolean;
  /** Shown instead while not `ready`, e.g. what to choose; null when the fields say what is wrong */
  prompt: ReactNode;
  isEmpty: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  if (!ready) return prompt;
  if (report.isPending) return <Loading />;
  if (report.isError) return <ReportError error={report.error} onRetry={() => report.refetch()} />;
  if (isEmpty(report.data)) {
    return (
      <Card>
        <EmptyList>Ingen aftener fundet.</EmptyList>
      </Card>
    );
  }
  return (
    <Card aria-busy={report.isFetching} className={cn("transition-opacity", report.isPlaceholderData && "opacity-60")}>
      {children(report.data)}
    </Card>
  );
}

function Prompt({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function eveningCount(count: number): string {
  return count === 1 ? "1 aften" : `${formatCount(count)} aftener`;
}

/** The filters of side by side and staffing. */
function CompareFilters({
  idPrefix,
  filters,
  invalidPeriod,
  setParams,
}: {
  idPrefix: string;
  filters: Filters;
  invalidPeriod: string | null;
  setParams: SetParams;
}) {
  const organizers = useQuery({
    queryKey: ["organizers"],
    queryFn: () => unwrap(api.GET("/organizers", { params: { query: {} } })),
  });

  return (
    <section
      aria-label="Filtre"
      className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 lg:grid-cols-5"
    >
      <DateField
        id={`${idPrefix}-from`}
        label="Fra"
        required
        value={filters.from}
        invalid={invalidPeriod !== null}
        onChange={(from) => setParams({ from })}
      />
      <DateField
        id={`${idPrefix}-to`}
        label="Til"
        required
        value={filters.to}
        invalid={invalidPeriod !== null}
        onChange={(to) => setParams({ to })}
      />
      <WeekdayField id={`${idPrefix}-weekday`} placeholder="Alle ugedage" value={filters.weekday} setParams={setParams} />
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-organizer`}>Arrangør</Label>
        <NativeSelect
          id={`${idPrefix}-organizer`}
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
      <ExcludeSpecialField checked={filters.excludeSpecial} setParams={setParams} />
      <div className="col-span-full empty:hidden">
        <PeriodMessage message={invalidPeriod} />
      </div>
    </section>
  );
}

function WeekdayField({
  id,
  placeholder,
  value,
  setParams,
  className,
}: {
  id: string;
  /** The empty choice, e.g. "Alle ugedage" */
  placeholder: string;
  value: number | null;
  setParams: SetParams;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>Ugedag</Label>
      <NativeSelect id={id} value={value ?? ""} onChange={(e) => setParams({ weekday: e.target.value || null })}>
        <option value="">{placeholder}</option>
        {WEEKDAYS.map((name, i) => (
          <option key={name} value={i + 1}>
            {capitalize(name)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

function ExcludeSpecialField({ checked, setParams }: { checked: boolean; setParams: SetParams }) {
  return (
    <CheckboxField
      label="Udelad særlige forhold"
      checked={checked}
      onChange={(on) => setParams({ excludeSpecial: on ? "true" : null })}
    />
  );
}

function Count({ value }: { value: number | null }) {
  return <MissingValue value={value}>{value === null ? null : formatCount(value)}</MissingValue>;
}

/** An average guest count with one decimal: 520 → "520,0" */
function Average({ value }: { value: number | null }) {
  return <MissingValue value={value}>{value === null ? null : formatOneDecimal(value)}</MissingValue>;
}

/** The entrance prices that applied in a period, in the order they applied. */
function Prices({ prices }: { prices: number[] }) {
  return (
    <MissingValue value={prices.length === 0 ? null : prices}>
      {prices.map((ore) => formatOre(ore)).join(", ")}
    </MissingValue>
  );
}

/** The staff expense; an evening without one says so, so it is not read as 0,00 kr. spent. */
function StaffCost({ ore }: { ore: number }) {
  if (ore === 0) return <span className="text-muted-foreground italic">ingen registreret</span>;
  return <Money ore={ore} />;
}

/**
 * The staff expense as a share of the revenue. Without a staff expense, or without a revenue to
 * divide by, there is no share, which a dash says rather than a 0 %.
 */
function StaffShare({ night }: { night: StaffingNight }) {
  if (night.staffCostOre > 0 && night.staffCostShare !== null) return <span>{formatShare(night.staffCostShare)}</span>;
  if (night.staffCostOre > 0 && night.revenueTotalOre === null) return <MissingValue value={null} />;
  return (
    <span className="text-muted-foreground">
      <span aria-hidden>–</span>
      <span className="sr-only">ikke beregnet</span>
    </span>
  );
}

// The headings may wrap, so all the figures fit side by side on a laptop screen.
function Heading({ children, numeric = false }: { children: ReactNode; numeric?: boolean }) {
  return <TableHead className={cn("whitespace-normal", numeric && "text-right")}>{children}</TableHead>;
}

function NightCell({
  date,
  weekday,
  specialCondition,
}: {
  date: string;
  weekday: number;
  specialCondition: SpecialCondition | null;
}) {
  return (
    <div className="grid justify-items-start gap-1">
      <Link href={`/aftener/${date}`} className="font-medium underline-offset-4 hover:underline">
        {formatDate(date)}
      </Link>
      <span className="text-xs text-muted-foreground">{capitalize(weekdayName(weekday))}</span>
      {/* The marking is shown wherever the evening is shown (FR-006, US-25). */}
      {specialCondition ? <Badge variant="secondary">{SPECIAL_CONDITION_LABELS[specialCondition]}</Badge> : null}
    </div>
  );
}

function EventList({ events }: { events: EventBrief[] }) {
  return (
    <ul className="grid gap-0.5">
      {events.map((e) => (
        <li key={e.id}>
          {e.name}{" "}
          <span className="text-xs text-muted-foreground">
            · {EVENT_TYPE_LABELS[e.type]}
            {e.organizer ? ` · ${e.organizer.name}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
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
              <NightCell date={n.date} weekday={n.weekday} specialCondition={n.specialCondition} />
            </TableCell>
            <TableCell className="min-w-40 whitespace-normal">
              <EventList events={n.events} />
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

/** The figures of the two periods in two columns, one figure per row (FR-027). */
function BeforeAfterTable({ before, after }: { before: PeriodStats; after: PeriodStats }) {
  const rows: { key: string; label: string; value: (period: PeriodStats) => ReactNode }[] = [
    { key: "night-count", label: "Aftener", value: (p) => formatCount(p.nightCount) },
    { key: "avg-paying", label: "Betalende gæster i gennemsnit", value: (p) => <Average value={p.avgPayingGuests} /> },
    { key: "avg-total", label: "Gæster i alt i gennemsnit", value: (p) => <Average value={p.avgTotalGuests} /> },
    {
      key: "avg-revenue",
      label: "Omsætning fra entré og bar i gennemsnit",
      value: (p) => <Money ore={p.avgDoorAndBarRevenueOre} />,
    },
    { key: "prices", label: "Entrépris", value: (p) => <Prices prices={p.entrancePricesOre} /> },
  ];

  return (
    <Table aria-label="Før og efter">
      <TableHeader>
        <TableRow>
          <TableHead>
            <span className="sr-only">Tal</span>
          </TableHead>
          <PeriodHeading label="Før" period={before} />
          <PeriodHeading label="Efter" period={after} />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.key}>
            <TableHead scope="row" className="min-w-32 font-normal whitespace-normal">
              {row.label}
            </TableHead>
            <TableCell className="text-right tabular-nums" data-testid={`before-${row.key}`}>
              {row.value(before)}
            </TableCell>
            <TableCell className="text-right tabular-nums" data-testid={`after-${row.key}`}>
              {row.value(after)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function PeriodHeading({ label, period }: { label: string; period: PeriodStats }) {
  return (
    <TableHead scope="col" className="h-auto py-2 text-right whitespace-normal">
      <span className="block">{label}</span>
      <span className="block text-xs font-normal text-muted-foreground">
        {formatDate(period.from)}–{formatDate(period.to)}
      </span>
    </TableHead>
  );
}

function StaffingTable({ nights }: { nights: StaffingNight[] }) {
  return (
    <Table aria-label="Aftener med personaleudgift">
      <TableHeader>
        <TableRow>
          <Heading>Aften</Heading>
          <Heading>Events</Heading>
          <Heading numeric>Gæster i alt</Heading>
          <Heading numeric>Barsalg</Heading>
          <Heading numeric>Omsætning i alt</Heading>
          <Heading numeric>Personaleudgift</Heading>
          <Heading numeric>Personaleandel</Heading>
        </TableRow>
      </TableHeader>
      <TableBody>
        {nights.map((n) => (
          <TableRow key={n.date}>
            <TableCell>
              <NightCell date={n.date} weekday={n.weekday} specialCondition={n.specialCondition} />
            </TableCell>
            <TableCell className="min-w-40 whitespace-normal">
              <EventList events={n.events} />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              <Count value={n.totalGuests} />
            </TableCell>
            <TableCell className="text-right" data-testid="staffing-bar">
              <Money ore={n.barSalesOre} />
            </TableCell>
            <TableCell className="text-right" data-testid="staffing-revenue">
              <Money ore={n.revenueTotalOre} />
            </TableCell>
            <TableCell className="text-right" data-testid="staffing-cost">
              <StaffCost ore={n.staffCostOre} />
            </TableCell>
            <TableCell className="text-right tabular-nums" data-testid="staffing-share">
              <StaffShare night={n} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
