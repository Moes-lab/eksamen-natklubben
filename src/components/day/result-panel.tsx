"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckIcon, TargetIcon, TrendingDownIcon, TriangleAlertIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { MissingValue } from "@/components/missing-value";
import { Money } from "@/components/money";
import { ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, unwrap, type MissingItem } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { GOAL_METRIC_LABELS, capitalize, formatCount, weekdayName } from "@/lib/format";
import { formatOre } from "@/lib/money";

// The result of an opening day for the manager (US-01, US-02, FR-018–FR-020): revenue per
// source, the evening's expenses per category, contribution, the share of the month's fixed
// costs and the full result side by side, the goals for its weekday (US-09) and the bar's
// result (US-13). All numbers come from the server.

type ResultBreakdown = components["schemas"]["ResultBreakdown"];
type RevenueLine = components["schemas"]["RevenueLine"];
type BarFigures = components["schemas"]["BarFigures"];
type GoalStatus = components["schemas"]["GoalStatus"];

export const resultKey = (date: string) => ["result", date] as const;

const SOURCE_LABELS: Record<RevenueLine["source"], string> = {
  entrance: "Entré",
  main_bar: "Indebar",
  backyard: "Udebar",
  wardrobe: "Garderobe",
};

/** Shown next to the source; a registered amount needs no note. */
const STATUS_NOTES: Record<RevenueLine["status"], string | null> = {
  registered: null,
  closed: "lukket",
  missing: "kunne ikke aflæses",
  not_registered: "ikke registreret",
};

export function ResultPanel({ date }: { date: string }) {
  const titleId = useId();
  const result = useQuery({
    queryKey: resultKey(date),
    queryFn: () => unwrap(api.GET("/opening-days/{date}/result", { params: { path: { date } } })),
    // Read the newest figures on every visit, so a later expense shows at once (research R-13).
    staleTime: 0,
  });

  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId} className="text-lg">
          Resultat
        </CardTitle>
      </CardHeader>
      <CardContent>
        {result.isPending ? (
          <Loading label="Beregner resultatet…" />
        ) : result.isError ? (
          <ErrorState error={result.error} onRetry={() => result.refetch()} />
        ) : (
          <ResultBody result={result.data} />
        )}
      </CardContent>
    </Card>
  );
}

function ResultBody({ result: r }: { result: ResultBreakdown }) {
  return (
    <div className="grid gap-4">
      {r.isProvisional ? (
        <Alert>
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>Foreløbigt resultat</AlertTitle>
          <AlertDescription>
            <p>Tallene kan ændre sig, fordi der mangler:</p>
            <MissingList items={r.missing} />
          </AlertDescription>
        </Alert>
      ) : r.missing.length > 0 ? (
        <Alert>
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>Det fulde resultat mangler</AlertTitle>
          <AlertDescription>
            <MissingList items={r.missing} />
          </AlertDescription>
        </Alert>
      ) : null}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Figure label="Omsætning" testId="result-revenue" ore={r.revenueTotalOre} />
        <Figure label="Aftenens udgifter" testId="result-expenses" ore={r.nightExpensesTotalOre} />
        <Figure label="Dækningsbidrag" testId="result-contribution" ore={r.contributionOre} />
        <Figure label="Andel af faste udgifter" testId="result-share" ore={r.fixedCostShareOre}>
          {r.fixedCostShareOre === null ? (
            <dd className="text-xs text-muted-foreground">Mangler faste udgifter for måneden</dd>
          ) : null}
        </Figure>
        <Figure label="Fuldt resultat" testId="result-full" ore={r.fullResultOre}>
          {r.isLoss ? <LossMark /> : null}
        </Figure>
      </dl>

      <GoalSection result={r} />

      <div className="grid gap-4 lg:grid-cols-2">
        <RevenueTable result={r} />
        <ExpenseTable result={r} />
      </div>

      <BarSection result={r} />
    </div>
  );
}

function MissingList({ items }: { items: MissingItem[] }) {
  return (
    <ul className="mt-1 list-disc pl-5">
      {items.map((item) => (
        <li key={`${item.code}-${item.source ?? ""}`}>{item.label}</li>
      ))}
    </ul>
  );
}

/** One figure in the side-by-side row; the test id sits on the amount only. */
function Figure({
  label,
  testId,
  ore,
  children,
}: {
  label: string;
  testId: string;
  ore: number | null;
  children?: ReactNode;
}) {
  return (
    <div className="grid content-start gap-1 rounded-lg bg-muted/50 p-3">
      {/* Two figures side by side on a phone: a long word may break rather than run into the
          next figure when the user sets wider text spacing (WCAG 1.4.12). */}
      <dt className="text-sm wrap-anywhere text-muted-foreground">{label}</dt>
      <dd data-testid={testId} className="text-lg font-semibold">
        <Money ore={ore} className="proportional-nums" />
      </dd>
      {children}
    </div>
  );
}

/** A loss is shown with an icon and the word "Tab" – never with colour alone. */
function LossMark() {
  return (
    <dd className="flex items-center gap-1 text-sm font-medium text-destructive">
      <TrendingDownIcon aria-hidden className="size-4" />
      Tab
    </dd>
  );
}

function RevenueTable({ result: r }: { result: ResultBreakdown }) {
  return (
    <Table aria-label="Omsætning pr. kilde">
      <TableHeader>
        <TableRow>
          <TableHead>Omsætning</TableHead>
          <TableHead className="text-right">Beløb</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {r.revenues.map((line) => {
          const note = STATUS_NOTES[line.status];
          return (
            <TableRow key={line.source}>
              <TableCell>
                {SOURCE_LABELS[line.source]}
                {note ? <span className="ml-2 text-xs text-muted-foreground">({note})</span> : null}
              </TableCell>
              <TableCell className="text-right">
                <Money ore={line.amountOre} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Omsætning i alt</TableCell>
          <TableCell className="text-right">
            <Money ore={r.revenueTotalOre} />
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

function ExpenseTable({ result: r }: { result: ResultBreakdown }) {
  return (
    <Table aria-label="Aftenens udgifter pr. kategori">
      <TableHeader>
        <TableRow>
          <TableHead>Udgifter</TableHead>
          <TableHead className="text-right">Beløb</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {r.expensesByCategory.length === 0 ? (
          <TableRow>
            <TableCell colSpan={2} className="text-muted-foreground">
              Ingen udgifter er registreret.
            </TableCell>
          </TableRow>
        ) : (
          r.expensesByCategory.map((line) => (
            <TableRow key={line.category.id}>
              <TableCell>{line.category.name}</TableCell>
              <TableCell className="text-right">
                <Money ore={line.amountOre} />
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Aftenens udgifter i alt</TableCell>
          <TableCell className="text-right">
            <Money ore={r.nightExpensesTotalOre} />
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

function BarSection({ result: r }: { result: ResultBreakdown }) {
  const headingId = useId();
  const bar = r.bar;
  return (
    <div aria-labelledby={headingId} role="group" className="grid gap-2">
      <h3 id={headingId} className="font-medium">
        Barsalg
      </h3>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
        <BarFigure label="Indebar" ore={bar.mainBarOre} />
        <BarFigure label="Udebar" ore={bar.backyardOre} />
        <BarFigure label="Barsalg i alt" ore={bar.barSalesOre} />
        <BarFigure label="Pr. betalende gæst" ore={bar.perPayingGuestOre} />
        <BarFigure label="Pr. gæst" ore={bar.perGuestOre} />
      </dl>
      <BarResult bar={bar} />
      <p className="text-sm text-muted-foreground">
        Betalende gæster:{" "}
        <MissingValue value={r.payingGuests}>
          {r.payingGuests === null ? null : formatCount(r.payingGuests)}
        </MissingValue>
        {" · "}Gæster i alt:{" "}
        <MissingValue value={r.totalGuests}>
          {r.totalGuests === null ? null : formatCount(r.totalGuests)}
        </MissingValue>
      </p>
    </div>
  );
}

function BarFigure({ label, ore, testId }: { label: string; ore: number | null; testId?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd data-testid={testId} className="font-medium">
        <Money ore={ore} className="proportional-nums" />
      </dd>
    </div>
  );
}

/**
 * The bar's result: bar sales minus the expenses in the group Bar (US-13, FR-034). Without bar
 * expenses there is no result to show, and it says so instead.
 */
function BarResult({ bar }: { bar: BarFigures }) {
  if (bar.barExpensesOre === null) {
    return (
      <p data-testid="bar-result-missing" className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Barudgifter mangler</span> – barens resultat vises, når der er
        registreret udgifter i gruppen Bar.
      </p>
    );
  }
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
      <BarFigure label="Barens udgifter" ore={bar.barExpensesOre} testId="bar-expenses" />
      <BarFigure label="Barens resultat" ore={bar.barResultOre} testId="bar-result" />
    </dl>
  );
}

// ---- Goals for the evening's weekday (US-09, FR-032)

/** A number of guests as a count, a contribution or full result in kroner. */
function goalValue(metric: GoalStatus["metric"], value: number): string {
  return metric === "paying_guests" ? formatCount(value) : formatOre(value);
}

function GoalSection({ result: r }: { result: ResultBreakdown }) {
  const headingId = useId();
  // Without goals for the weekday nothing is shown or marked.
  if (r.goals.length === 0) return null;
  return (
    <div role="group" aria-labelledby={headingId} className="grid gap-2">
      {/* "lørdag" → "Mål for lørdage": every Danish weekday ends in -dag. */}
      <h3 id={headingId} className="font-medium">
        Mål for {weekdayName(r.weekday)}e
      </h3>
      <ul className="grid gap-2 sm:grid-cols-3">
        {r.goals.map((goal) => (
          <li
            key={goal.metric}
            data-testid={`goal-${goal.metric}`}
            className="grid content-start gap-1 rounded-lg border border-border p-3"
          >
            <span className="text-sm text-muted-foreground">{capitalize(GOAL_METRIC_LABELS[goal.metric])}</span>
            <span className="font-medium">
              <MissingValue value={goal.actual}>
                {goal.actual === null ? null : goalValue(goal.metric, goal.actual)}
              </MissingValue>
              <span className="font-normal text-muted-foreground"> · mål {goalValue(goal.metric, goal.target)}</span>
            </span>
            <GoalMark goal={goal} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Below the goal: an icon and the words "Under mål" – never colour alone. A missing figure is not judged. */
function GoalMark({ goal }: { goal: GoalStatus }) {
  if (goal.isBelow) {
    return (
      <span className="flex items-center gap-1 text-sm font-medium">
        <TargetIcon aria-hidden className="size-4" />
        Under mål
      </span>
    );
  }
  if (goal.actual === null) {
    return <span className="text-sm text-muted-foreground">Kan ikke vurderes, før tallet er registreret</span>;
  }
  return (
    <span className="flex items-center gap-1 text-sm text-muted-foreground">
      <CheckIcon aria-hidden className="size-4" />
      Målet er nået
    </span>
  );
}
