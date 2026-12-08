"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/forms/amount-input";
import { ChoiceGroup } from "@/components/forms/choice-group";
import { Money } from "@/components/money";
import { ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api/client";
import { saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";

type Revenue = components["schemas"]["Revenue"];
type RevenueSource = components["schemas"]["RevenueSource"];
type RevenueStatus = components["schemas"]["RevenueStatus"];

const SOURCE_LABELS: Record<RevenueSource, string> = {
  entrance: "Entré",
  main_bar: "Indebar",
  backyard: "Udebar",
  wardrobe: "Garderobe",
};

const STATUS_OPTIONS = [
  { value: "registered", label: "Registreret" },
  { value: "closed", label: "Lukket" },
  { value: "missing", label: "Mangler" },
] as const;

type Draft = { status: RevenueStatus; amountOre: number | null; reason: string };

function draftFrom(item: Revenue): Draft {
  return {
    status: item.status,
    amountOre: item.status === "registered" ? item.amountOre : null,
    reason: item.missingReason ?? "",
  };
}

function isDirty(item: Revenue, draft: Draft): boolean {
  if (draft.status === "not_registered") return false;
  const saved = draftFrom(item);
  return (
    saved.status !== draft.status ||
    (draft.status === "registered" && saved.amountOre !== draft.amountOre) ||
    (draft.status === "missing" && saved.reason !== draft.reason.trim())
  );
}

export function RevenueSection({ date }: { date: string }) {
  const revenues = useQuery({
    queryKey: ["revenues", date],
    queryFn: () => unwrap(api.GET("/opening-days/{date}/revenues", { params: { path: { date } } })),
  });

  if (revenues.isPending) return <Loading />;
  if (revenues.isError) return <ErrorState error={revenues.error} onRetry={() => revenues.refetch()} />;
  return <RevenueForm date={date} data={revenues.data} />;
}

function RevenueForm({ date, data }: { date: string; data: components["schemas"]["RevenueList"] }) {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(data.items.map((item) => [item.source, draftFrom(item)])),
  );
  const [problems, setProblems] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: async () => {
      const found: Record<string, string> = {};
      const jobs: { source: RevenueSource; body: components["schemas"]["RevenueInput"] }[] = [];
      for (const item of data.items) {
        const draft = drafts[item.source];
        if (!isDirty(item, draft)) continue;
        if (draft.status === "registered") {
          if (draft.amountOre === null) found[item.source] = "Skriv et beløb.";
          else jobs.push({ source: item.source, body: { status: "registered", amountOre: draft.amountOre } });
        } else if (draft.status === "closed") {
          jobs.push({ source: item.source, body: { status: "closed" } });
        } else if (draft.status === "missing") {
          if (draft.reason.trim() === "") found[item.source] = "Skriv en begrundelse.";
          else jobs.push({ source: item.source, body: { status: "missing", missingReason: draft.reason.trim() } });
        }
      }
      setProblems(found);
      if (Object.keys(found).length > 0) throw new Error("validation");
      for (const job of jobs) {
        await unwrap(
          api.PUT("/opening-days/{date}/revenues/{source}", {
            params: { path: { date, source: job.source } },
            body: job.body,
          }),
        );
      }
      return jobs.length;
    },
    onSuccess: async (count) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["revenues", date] }),
        queryClient.invalidateQueries({ queryKey: ["opening-day", date] }),
      ]);
      toast.success(count === 0 ? "Ingen ændringer at gemme." : "Indtægter gemt.");
    },
  });

  function update(source: string, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [source]: { ...current[source], ...patch } }));
  }

  const hasFormError = save.isError && !(save.error instanceof Error && save.error.message === "validation");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Indtægter</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {data.items.map((item) => {
          const draft = drafts[item.source];
          const label = SOURCE_LABELS[item.source];
          return (
            <div
              key={item.source}
              role="group"
              aria-label={label}
              className="grid gap-2 border-b border-border pb-4 last:border-b-0 last:pb-0"
            >
              <h3 className="font-medium">{label}</h3>
              <ChoiceGroup
                label={`${label}, status`}
                options={[...STATUS_OPTIONS]}
                value={draft.status === "not_registered" ? null : draft.status}
                onChange={(status) => update(item.source, { status })}
              />
              {draft.status === "registered" ? (
                <AmountInput
                  label={`${label}, beløb`}
                  valueOre={draft.amountOre}
                  onChange={(amountOre) => update(item.source, { amountOre })}
                  error={problems[item.source]}
                />
              ) : null}
              {draft.status === "closed" ? (
                <p className="text-sm text-muted-foreground">Kilden var lukket og tæller som 0,00 kr.</p>
              ) : null}
              {draft.status === "missing" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor={`reason-${item.source}`}>{label}, begrundelse</Label>
                  <Input
                    id={`reason-${item.source}`}
                    className="h-11 text-base"
                    maxLength={500}
                    value={draft.reason}
                    aria-invalid={problems[item.source] ? true : undefined}
                    onChange={(e) => update(item.source, { reason: e.target.value })}
                  />
                  {problems[item.source] ? (
                    <p className="text-sm text-destructive">{problems[item.source]}</p>
                  ) : null}
                  <p className="text-sm text-muted-foreground">Resultatet er foreløbigt, indtil kilden er registreret.</p>
                </div>
              ) : null}
              {draft.status === "not_registered" ? (
                <p className="text-sm text-muted-foreground">Ikke registreret endnu.</p>
              ) : null}
            </div>
          );
        })}

        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg bg-muted p-3">
          <span className="font-medium">Omsætning i alt</span>
          <span data-testid="revenue-total" className="text-lg font-semibold">
            <Money ore={data.totalOre} />
          </span>
          {data.isProvisional ? <Badge variant="outline">Foreløbig</Badge> : null}
        </div>

        {hasFormError ? (
          <Alert variant="destructive">
            <AlertTitle>Indtægterne blev ikke gemt</AlertTitle>
            <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
          </Alert>
        ) : null}
        <Button size="lg" className="h-11" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Gemmer…" : "Gem indtægter"}
        </Button>
      </CardContent>
    </Card>
  );
}
