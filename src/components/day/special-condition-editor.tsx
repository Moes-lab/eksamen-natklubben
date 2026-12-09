"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/forms/native-select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api/client";
import { invalidateEveningLists } from "@/lib/api/evening-queries";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import { SPECIAL_CONDITION_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";

// Marking an evening with a special condition such as a school holiday (US-25, FR-006). The
// marking is shown wherever the evening is shown, and the comparisons can leave such evenings out
// (FR-028). Manager and booker, also when the evening is closed (contracts/openapi.yaml,
// updateOpeningDay).

type OpeningDay = components["schemas"]["OpeningDay"];
type SpecialCondition = components["schemas"]["SpecialCondition"];

const NOTE_MAX = 200;
const CONDITIONS = Object.entries(SPECIAL_CONDITION_LABELS) as [SpecialCondition, string][];

export function SpecialConditionEditor({ day }: { day: OpeningDay }) {
  // A new form whenever the saved marking changes, so the fields start from what is saved.
  return <MarkingForm key={`${day.specialCondition ?? ""}|${day.specialConditionNote ?? ""}`} day={day} />;
}

function MarkingForm({ day }: { day: OpeningDay }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [condition, setCondition] = useState<SpecialCondition | "">(day.specialCondition ?? "");
  const [note, setNote] = useState(day.specialConditionNote ?? "");

  // Without a marking there is no note either.
  const nextCondition = condition === "" ? null : condition;
  const nextNote = nextCondition === null || note.trim() === "" ? null : note.trim();
  const changed = nextCondition !== day.specialCondition || nextNote !== day.specialConditionNote;

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH("/opening-days/{date}", {
          params: { path: { date: day.date } },
          body: { specialCondition: nextCondition, specialConditionNote: nextNote },
        }),
      ),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["opening-day", day.date], updated);
      toast.success(updated.specialCondition ? "Markeringen er gemt." : "Markeringen er fjernet.");
      await Promise.all([
        invalidateEveningLists(queryClient),
        queryClient.invalidateQueries({ queryKey: ["history", day.date] }),
      ]);
    },
  });
  const noteError = fieldErrors(save.error).specialConditionNote;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (changed && !save.isPending) save.mutate();
  }

  return (
    <Card role="region" aria-labelledby={`${id}-title`}>
      <CardHeader>
        <CardTitle>
          <h2 id={`${id}-title`}>Særlige forhold</h2>
        </CardTitle>
        <CardDescription>
          Markér aftenen, hvis noget særligt kan gøre tallene skæve, fx skoleferie eller en helligdag.
          Markeringen vises, hvor aftenen vises, og aftenen kan udelades, når aftener sammenlignes.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <form
          onSubmit={handleSubmit}
          className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-start"
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-condition`}>Markering</Label>
            <NativeSelect
              id={`${id}-condition`}
              value={condition}
              onChange={(e) => setCondition(e.target.value as SpecialCondition | "")}
            >
              <option value="">Ingen markering</option>
              {CONDITIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-note`}>Note (valgfri)</Label>
            <Input
              id={`${id}-note`}
              className="h-11 text-base"
              maxLength={NOTE_MAX}
              disabled={nextCondition === null}
              placeholder={nextCondition === null ? undefined : "Fx vinterferie"}
              value={nextCondition === null ? "" : note}
              aria-invalid={noteError ? true : undefined}
              aria-describedby={`${id}-note-hint`}
              onChange={(e) => setNote(e.target.value)}
            />
            <p id={`${id}-note-hint`} className={cn("text-sm", noteError ? "text-destructive" : "text-muted-foreground")}>
              {noteError ?? `Højst ${NOTE_MAX} tegn. Skriv ikke navne eller andre personoplysninger.`}
            </p>
          </div>
          <Button
            type="submit"
            size="lg"
            className="h-11 sm:col-span-2 sm:justify-self-start"
            disabled={!changed || save.isPending}
          >
            {save.isPending ? "Gemmer…" : "Gem markering"}
          </Button>
        </form>
        {save.isError && !noteError ? (
          <Alert variant="destructive">
            <AlertTitle>Markeringen blev ikke gemt</AlertTitle>
            <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
