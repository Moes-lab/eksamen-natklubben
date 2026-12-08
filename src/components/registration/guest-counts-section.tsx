"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { MissingValue } from "@/components/missing-value";
import { ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import {
  GUEST_CATEGORIES,
  GUEST_DEFINITIONS_NOTICE,
  GUEST_DEFINITIONS_PENDING,
  type GuestCategoryKey,
} from "@/lib/guest-categories";

type GuestCounts = components["schemas"]["GuestCounts"];

const WHOLE_NUMBER_ERROR = "Skriv et helt tal på 0 eller derover.";

export function GuestCountsSection({ date }: { date: string }) {
  const counts = useQuery({
    queryKey: ["guest-counts", date],
    queryFn: () => unwrap(api.GET("/opening-days/{date}/guest-counts", { params: { path: { date } } })),
  });
  if (counts.isPending) return <Loading />;
  if (counts.isError) return <ErrorState error={counts.error} onRetry={() => counts.refetch()} />;
  return <GuestCountsForm date={date} data={counts.data} />;
}

function GuestCountsForm({ date, data }: { date: string; data: GuestCounts }) {
  const queryClient = useQueryClient();
  const [texts, setTexts] = useState<Record<GuestCategoryKey, string>>(() => ({
    paying: data.paying === null ? "" : String(data.paying),
    guestList: data.guestList === null ? "" : String(data.guestList),
    regularPlusOne: data.regularPlusOne === null ? "" : String(data.regularPlusOne),
    companions: data.companions === null ? "" : String(data.companions),
  }));
  const [localErrors, setLocalErrors] = useState<Partial<Record<GuestCategoryKey, string>>>({});

  const save = useMutation({
    mutationFn: async () => {
      const found: Partial<Record<GuestCategoryKey, string>> = {};
      const body: Record<GuestCategoryKey, number | null> = {
        paying: null,
        guestList: null,
        regularPlusOne: null,
        companions: null,
      };
      for (const { key } of GUEST_CATEGORIES) {
        const text = texts[key].trim();
        if (text === "") continue;
        // Negative numbers, decimals and text are rejected before submit (FR-015).
        if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) found[key] = WHOLE_NUMBER_ERROR;
        else body[key] = Number(text);
      }
      setLocalErrors(found);
      if (Object.keys(found).length > 0) throw new Error("validation");
      return unwrap(api.PUT("/opening-days/{date}/guest-counts", { params: { path: { date } }, body }));
    },
    onSuccess: async (saved) => {
      queryClient.setQueryData(["guest-counts", date], saved);
      await queryClient.invalidateQueries({ queryKey: ["opening-day", date] });
      toast.success("Gæstetal gemt.");
    },
  });

  const serverErrors = fieldErrors(save.error);
  const isLocalValidation = save.error instanceof Error && save.error.message === "validation";
  const totalGuests = (save.data ?? data).totalGuests;
  const payingGuests = (save.data ?? data).paying;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Gæster</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {GUEST_DEFINITIONS_PENDING ? (
          <p className="text-sm text-muted-foreground">{GUEST_DEFINITIONS_NOTICE}</p>
        ) : null}
        {GUEST_CATEGORIES.map(({ key, label, definition }) => {
          const error = localErrors[key] ?? serverErrors[key];
          const inputId = `guests-${key}`;
          return (
            <div key={key} className="grid gap-1.5">
              <Label htmlFor={inputId}>{label}</Label>
              <p id={`${inputId}-definition`} className="text-sm text-muted-foreground">
                {definition}
              </p>
              <Input
                id={inputId}
                inputMode="numeric"
                autoComplete="off"
                className="h-11 text-right text-base tabular-nums"
                value={texts[key]}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${inputId}-definition${error ? ` ${inputId}-error` : ""}`}
                onChange={(e) => setTexts((current) => ({ ...current, [key]: e.target.value }))}
              />
              {error ? (
                <p id={`${inputId}-error`} className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}

        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted p-3">
          <div>
            <dt className="text-sm text-muted-foreground">Betalende</dt>
            <dd data-testid="guests-paying" className="text-lg font-semibold">
              <MissingValue value={payingGuests} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Gæster i alt</dt>
            <dd data-testid="guests-total" className="text-lg font-semibold">
              <MissingValue value={totalGuests} />
            </dd>
          </div>
        </dl>

        {save.isError && !isLocalValidation ? (
          <Alert variant="destructive">
            <AlertTitle>Gæstetallene blev ikke gemt</AlertTitle>
            <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
          </Alert>
        ) : null}
        <Button size="lg" className="h-11" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Gemmer…" : "Gem gæstetal"}
        </Button>
      </CardContent>
    </Card>
  );
}
