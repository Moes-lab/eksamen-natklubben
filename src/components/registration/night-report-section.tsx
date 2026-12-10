"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ChoiceGroup } from "@/components/forms/choice-group";
import {
  EVENT_TYPE_LABELS,
  EventEditor,
  newEventDraft,
  toEventInput,
  type EventDraft,
} from "@/components/forms/opening-day-form";
import { ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";

type NightReport = components["schemas"]["NightReport"];
type Event = components["schemas"]["Event"];

const MOODS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));
const PERSONAL_DATA_NOTE = "Skriv ikke navne eller andre personoplysninger.";

export function NightReportSection({ date, events }: { date: string; events: Event[] }) {
  const report = useQuery({
    queryKey: ["night-report", date],
    queryFn: () => unwrap(api.GET("/opening-days/{date}/night-report", { params: { path: { date } } })),
  });
  if (report.isPending) return <Loading />;
  if (report.isError) return <ErrorState error={report.error} onRetry={() => report.refetch()} />;
  return (
    <div className="grid gap-4">
      <EventsCard date={date} events={events} />
      <NightReportForm date={date} data={report.data} />
    </div>
  );
}

/** Event, organizer and lineup come from the opening day; with no event, one can be added. */
function EventsCard({ date, events }: { date: string; events: Event[] }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<EventDraft | null>(null);

  const add = useMutation({
    mutationFn: (d: EventDraft) =>
      unwrap(api.POST("/opening-days/{date}/events", { params: { path: { date } }, body: toEventInput(d) })),
    onSuccess: async () => {
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["opening-day", date] });
      toast.success("Event tilføjet.");
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Event, arrangør og lineup</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {events.length === 0 ? (
          <p className="font-medium">Tilføj et event først</p>
        ) : (
          <ul className="grid gap-3">
            {events.map((event) => (
              <li key={event.id} className="grid gap-0.5">
                <span className="font-medium">{event.name}</span>
                <span className="text-sm text-muted-foreground">
                  {EVENT_TYPE_LABELS[event.type]}
                  {event.organizer ? ` · Arrangør: ${event.organizer.name}` : " · Ingen arrangør"}
                </span>
                <span className="text-sm text-muted-foreground">
                  Lineup: {event.djs.length > 0 ? event.djs.map((dj) => dj.name).join(", ") : "ingen DJs"}
                </span>
              </li>
            ))}
          </ul>
        )}
        {draft ? (
          <>
            <EventEditor draft={draft} onChange={setDraft} idPrefix="night-event" onRemove={() => setDraft(null)} />
            {add.isError ? (
              <Alert variant="destructive">
                <AlertTitle>Eventet blev ikke tilføjet</AlertTitle>
                <AlertDescription>{saveErrorMessage(add.error)}</AlertDescription>
              </Alert>
            ) : null}
            <Button
              className="h-11 justify-self-start"
              disabled={draft.name.trim() === "" || add.isPending}
              onClick={() => add.mutate(draft)}
            >
              Gem event
            </Button>
          </>
        ) : (
          <Button variant="outline" className="h-11 justify-self-start" onClick={() => setDraft(newEventDraft())}>
            Tilføj event
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function NightReportForm({ date, data }: { date: string; data: NightReport }) {
  const queryClient = useQueryClient();
  const [moodScore, setMoodScore] = useState<number | null>(data.moodScore);
  const [moodComment, setMoodComment] = useState(data.moodComment ?? "");
  const [narrative, setNarrative] = useState(data.narrative ?? "");
  const [problems, setProblems] = useState(data.problems ?? "");
  const [damages, setDamages] = useState(data.damages ?? "");
  const [followUpNotes, setFollowUpNotes] = useState(data.followUpNotes ?? "");

  const orNull = (text: string) => (text.trim() === "" ? null : text.trim());

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/opening-days/{date}/night-report", {
          params: { path: { date } },
          body: {
            moodScore,
            moodComment: orNull(moodComment),
            narrative: orNull(narrative),
            problems: orNull(problems),
            damages: orNull(damages),
            followUpNotes: orNull(followUpNotes),
          },
        }),
      ),
    onSuccess: async (saved) => {
      queryClient.setQueryData(["night-report", date], saved);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["opening-day", date] }),
        queryClient.invalidateQueries({ queryKey: ["period-report"] }),
      ]);
      toast.success("Night report gemt.");
    },
  });
  const errors = fieldErrors(save.error);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Night report</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Stemning (1–5)</span>
          <ChoiceGroup label="Stemning" options={MOODS} value={moodScore} onChange={setMoodScore} />
          {errors.moodScore ? <p className="text-sm text-destructive">{errors.moodScore}</p> : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="mood-comment">Kommentar til stemningen</Label>
          <Input
            id="mood-comment"
            className="h-11 text-base"
            maxLength={500}
            value={moodComment}
            aria-invalid={errors.moodComment ? true : undefined}
            onChange={(e) => setMoodComment(e.target.value)}
          />
        </div>
        <TextField id="nr-narrative" label="Aftenens forløb" value={narrative} onChange={setNarrative} error={errors.narrative} />
        <TextField
          id="nr-problems"
          label="Problemer"
          hint={PERSONAL_DATA_NOTE}
          value={problems}
          onChange={setProblems}
          error={errors.problems}
        />
        <TextField
          id="nr-damages"
          label="Skader"
          hint={PERSONAL_DATA_NOTE}
          value={damages}
          onChange={setDamages}
          error={errors.damages}
        />
        <TextField
          id="nr-follow-up"
          label="Noter til opfølgning"
          value={followUpNotes}
          onChange={setFollowUpNotes}
          error={errors.followUpNotes}
        />
        {save.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Night reporten blev ikke gemt</AlertTitle>
            <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
          </Alert>
        ) : null}
        <Button size="lg" className="h-11" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Gemmer…" : "Gem night report"}
        </Button>
      </CardContent>
    </Card>
  );
}

function TextField({
  id,
  label,
  hint,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <Textarea
        id={id}
        maxLength={5000}
        rows={3}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
