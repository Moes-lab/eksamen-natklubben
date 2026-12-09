"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { toast } from "sonner";
import { AMOUNT_ERROR } from "@/components/forms/amount-input";
import { ErrorState, Forbidden, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { GOAL_METRIC_LABELS, WEEKDAYS, capitalize } from "@/lib/format";
import { formatOre, parseKroner } from "@/lib/money";
import { cn } from "@/lib/utils";

// Goals per weekday for paying guests, contribution and full result (US-09, FR-032, quickstart
// V11 step 3). An evening below a goal for its weekday is marked on the dashboard; an empty field
// is no goal, and without goals nothing is marked. The whole list is saved at once.

type Goal = components["schemas"]["Goal"];
type GoalList = components["schemas"]["GoalList"];
type GoalMetric = components["schemas"]["GoalMetric"];
type Kind = "count" | "money";

const GOALS_KEY = ["goals"] as const;
const METRICS: { metric: GoalMetric; kind: Kind; unit: string }[] = [
  { metric: "paying_guests", kind: "count", unit: "gæster" },
  { metric: "contribution", kind: "money", unit: "kr." },
  { metric: "full_result", kind: "money", unit: "kr." },
];
const KIND = Object.fromEntries(METRICS.map((m) => [m.metric, m.kind])) as Record<GoalMetric, Kind>;
const COUNT_ERROR = "Skriv et helt antal gæster, fx 550.";
// Whole numbers with optional "." thousands separators: "550", "1.200".
const COUNT_PATTERN = /^(\d{1,3}(?:\.\d{3})+|\d+)$/;

/** One text per field, keyed "weekday:metric"; an empty text is no goal. */
type Texts = Record<string, string>;

const fieldKey = (weekday: number, metric: GoalMetric) => `${weekday}:${metric}`;
const fieldId = (key: string) => `goal-${key.replace(":", "-")}`;

function parseCount(text: string): number | null {
  const trimmed = text.trim();
  if (!COUNT_PATTERN.test(trimmed)) return null;
  const count = Number(trimmed.replaceAll(".", ""));
  return Number.isSafeInteger(count) ? count : null;
}

function textOf(goal: Goal): string {
  return KIND[goal.metric] === "money" ? formatOre(goal.target, { currency: false }) : String(goal.target);
}

function textsFrom(goals: readonly Goal[]): Texts {
  return Object.fromEntries(goals.map((goal) => [fieldKey(goal.weekday, goal.metric), textOf(goal)]));
}

/** The goals in the fields, by weekday and metric, or why a field cannot be saved. */
function parseTexts(texts: Texts): { goals: Goal[]; problems: Record<string, string> } {
  const goals: Goal[] = [];
  const problems: Record<string, string> = {};
  WEEKDAYS.forEach((_, index) => {
    const weekday = index + 1;
    for (const { metric, kind } of METRICS) {
      const key = fieldKey(weekday, metric);
      const text = texts[key]?.trim() ?? "";
      if (text === "") continue;
      const target = kind === "money" ? parseKroner(text) : parseCount(text);
      if (target === null) problems[key] = kind === "money" ? AMOUNT_ERROR : COUNT_ERROR;
      else goals.push({ weekday, metric, target });
    }
  });
  return { goals, problems };
}

/** A 422 points at "goals.<index>…" in the list that was sent; the message goes to that field. */
function serverProblems(error: unknown, sent: readonly Goal[]): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const problems: Record<string, string> = {};
  for (const { path, message } of error.errors) {
    const index = /^goals\.(\d+)/.exec(path)?.[1];
    const goal = index === undefined ? undefined : sent[Number(index)];
    if (goal) problems[fieldKey(goal.weekday, goal.metric)] = message;
  }
  return problems;
}

export default function GoalsPage() {
  const { data: user } = useCurrentUser();
  if (!user) return <Loading />;
  // Goals are for the manager only (contracts/README.md).
  if (user.role !== "manager") return <Forbidden />;
  return <Goals />;
}

function Goals() {
  const goals = useQuery({
    queryKey: GOALS_KEY,
    queryFn: () => unwrap(api.GET("/goals")),
  });

  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">Mål</h1>
        <p className="text-muted-foreground">
          Aftener under målet for deres ugedag markeres med &quot;Under mål&quot; på dashboardet. Et tomt felt betyder
          intet mål.
        </p>
      </header>

      {goals.isPending ? (
        <Loading />
      ) : goals.isError ? (
        <ErrorState error={goals.error} onRetry={() => goals.refetch()} />
      ) : (
        <GoalForm initial={goals.data} />
      )}
    </div>
  );
}

function GoalForm({ initial }: { initial: GoalList }) {
  const queryClient = useQueryClient();
  const [texts, setTexts] = useState<Texts>(() => textsFrom(initial.goals));
  const [problems, setProblems] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: (goals: Goal[]) => unwrap(api.PUT("/goals", { body: { goals } })),
    onSuccess: async (saved) => {
      queryClient.setQueryData(GOALS_KEY, saved);
      setTexts(textsFrom(saved.goals));
      // The markers on the dashboard and on the evenings follow the goals.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["period-report"] }),
        queryClient.invalidateQueries({ queryKey: ["result"] }),
      ]);
      toast.success(saved.goals.length === 0 ? "Alle mål er fjernet. Ingen aftener markeres." : "Målene er gemt.");
    },
    onError: (error, sent) => setProblems(serverProblems(error, sent)),
  });

  function change(key: string, text: string) {
    setTexts((current) => ({ ...current, [key]: text }));
    // The field's old complaint no longer fits what is typed now.
    setProblems((current) => {
      if (!(key in current)) return current;
      const rest = { ...current };
      delete rest[key];
      return rest;
    });
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const parsed = parseTexts(texts);
    setProblems(parsed.problems);
    if (Object.keys(parsed.problems).length > 0) return;
    save.mutate(parsed.goals);
  }

  const hasText = Object.values(texts).some((text) => text.trim() !== "");
  // A failure without a field to point at, e.g. no connection.
  const failed = save.isError && Object.keys(serverProblems(save.error, save.variables ?? [])).length === 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mål pr. ugedag</CardTitle>
        <CardDescription>
          Betalende gæster i antal, dækningsbidrag og fuldt resultat i kroner. Et mål gælder alle aftener på den
          ugedag.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form aria-label="Mål pr. ugedag" className="grid gap-4" onSubmit={submit} noValidate>
          {/* Column headings on a wide screen; on a phone every field has its own label. */}
          <div aria-hidden className="hidden gap-3 text-sm font-medium text-muted-foreground md:grid md:grid-cols-[7rem_repeat(3,minmax(0,1fr))]">
            <span>Ugedag</span>
            {METRICS.map(({ metric }) => (
              <span key={metric} className="text-right">
                {capitalize(GOAL_METRIC_LABELS[metric])}
              </span>
            ))}
          </div>

          <div className="grid gap-4 md:gap-3">
            {WEEKDAYS.map((name, index) => {
              const weekday = index + 1;
              const headingId = `goal-weekday-${weekday}`;
              return (
                <div
                  key={weekday}
                  role="group"
                  aria-labelledby={headingId}
                  className="grid gap-3 border-b border-border pb-4 last:border-b-0 last:pb-0 md:grid-cols-[7rem_repeat(3,minmax(0,1fr))] md:items-start md:pb-3"
                >
                  <h2 id={headingId} className="font-medium md:flex md:h-11 md:items-center">
                    {capitalize(name)}
                  </h2>
                  {METRICS.map(({ metric, kind, unit }) => {
                    const key = fieldKey(weekday, metric);
                    return (
                      <GoalField
                        key={key}
                        id={fieldId(key)}
                        label={capitalize(GOAL_METRIC_LABELS[metric])}
                        kind={kind}
                        unit={unit}
                        value={texts[key] ?? ""}
                        error={problems[key]}
                        onChange={(text) => change(key, text)}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>

          {Object.keys(problems).length > 0 ? (
            <p role="alert" className="text-sm text-destructive">
              Målene er ikke gemt. Ret de markerede felter.
            </p>
          ) : null}
          {failed ? (
            <Alert variant="destructive">
              <AlertTitle>Målene blev ikke gemt</AlertTitle>
              <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" className="h-11" disabled={save.isPending}>
              {save.isPending ? "Gemmer…" : "Gem mål"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11"
              disabled={!hasText || save.isPending}
              onClick={() => {
                setTexts({});
                setProblems({});
              }}
            >
              Ryd alle felter
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function GoalField({
  id,
  label,
  kind,
  unit,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  kind: Kind;
  unit: string;
  value: string;
  error?: string;
  onChange: (text: string) => void;
}) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id} className="md:sr-only">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          inputMode={kind === "money" ? "decimal" : "numeric"}
          autoComplete="off"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn("h-11 text-right text-base tabular-nums", kind === "money" ? "pr-10" : "pr-16")}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          {unit}
        </span>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
