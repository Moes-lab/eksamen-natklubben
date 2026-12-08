"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AmountInput } from "@/components/forms/amount-input";
import { NativeSelect } from "@/components/forms/native-select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import { driftsdato } from "@/lib/driftsdato";
import { suggestAgeLimit } from "@/lib/opening-day";
import type { components } from "@/lib/api/schema";

type EventType = components["schemas"]["EventType"];
type EventInput = components["schemas"]["EventInput"];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  club_night: "Klubaften",
  early_event: "Early event",
  concert: "Koncert",
  other: "Andet",
};

export type EventDraft = {
  /** Local key for React lists only. */
  key: string;
  name: string;
  type: EventType;
  genre: string;
  organizerId: number | null;
  djIds: number[];
};

let draftCounter = 0;
export function newEventDraft(): EventDraft {
  draftCounter += 1;
  return { key: `event-${draftCounter}`, name: "", type: "club_night", genre: "", organizerId: null, djIds: [] };
}

export function toEventInput(draft: EventDraft): EventInput {
  return {
    name: draft.name.trim(),
    type: draft.type,
    genre: draft.genre.trim() === "" ? null : draft.genre.trim(),
    organizerId: draft.organizerId,
    djIds: draft.djIds,
  };
}

const ORGANIZERS_KEY = ["organizers"] as const;
const DJS_KEY = ["djs"] as const;

/** Fields for one event: name, type, genre, organizer and lineup (existing or created inline). */
export function EventEditor({
  draft,
  onChange,
  onRemove,
  idPrefix,
}: {
  draft: EventDraft;
  onChange: (next: EventDraft) => void;
  onRemove?: () => void;
  idPrefix: string;
}) {
  const queryClient = useQueryClient();
  const organizers = useQuery({
    queryKey: ORGANIZERS_KEY,
    queryFn: () => unwrap(api.GET("/organizers", { params: { query: {} } })),
  });
  const djs = useQuery({
    queryKey: DJS_KEY,
    queryFn: () => unwrap(api.GET("/djs", { params: { query: {} } })),
  });
  const [newOrganizer, setNewOrganizer] = useState("");
  const [newDj, setNewDj] = useState("");

  const createOrganizer = useMutation({
    mutationFn: (name: string) => unwrap(api.POST("/organizers", { body: { name } })),
    onSuccess: async (organizer) => {
      await queryClient.invalidateQueries({ queryKey: ORGANIZERS_KEY });
      setNewOrganizer("");
      onChange({ ...draft, organizerId: organizer.id });
    },
  });
  const createDj = useMutation({
    mutationFn: (name: string) => unwrap(api.POST("/djs", { body: { name } })),
    onSuccess: async (dj) => {
      await queryClient.invalidateQueries({ queryKey: DJS_KEY });
      setNewDj("");
      onChange({ ...draft, djIds: [...draft.djIds, dj.id] });
    },
  });

  function toggleDj(id: number, on: boolean) {
    onChange({ ...draft, djIds: on ? [...draft.djIds, id] : draft.djIds.filter((x) => x !== id) });
  }

  return (
    <div className="grid gap-3 rounded-lg border border-border p-3">
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-name`}>Eventnavn</Label>
        <Input
          id={`${idPrefix}-name`}
          className="h-11 text-base"
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-type`}>Type</Label>
          <NativeSelect
            id={`${idPrefix}-type`}
            value={draft.type}
            onChange={(e) => onChange({ ...draft, type: e.target.value as EventType })}
          >
            {Object.entries(EVENT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-genre`}>Genre</Label>
          <Input
            id={`${idPrefix}-genre`}
            className="h-11 text-base"
            value={draft.genre}
            onChange={(e) => onChange({ ...draft, genre: e.target.value })}
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-organizer`}>Arrangør</Label>
        <NativeSelect
          id={`${idPrefix}-organizer`}
          value={draft.organizerId ?? ""}
          onChange={(e) => onChange({ ...draft, organizerId: e.target.value === "" ? null : Number(e.target.value) })}
        >
          <option value="">Ingen arrangør</option>
          {(organizers.data ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </NativeSelect>
        <div className="flex gap-2">
          <Input
            aria-label="Ny arrangør"
            placeholder="Ny arrangør"
            className="h-11 text-base"
            value={newOrganizer}
            onChange={(e) => setNewOrganizer(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={newOrganizer.trim() === "" || createOrganizer.isPending}
            onClick={() => createOrganizer.mutate(newOrganizer.trim())}
          >
            Opret arrangør
          </Button>
        </div>
        {createOrganizer.isError ? (
          <p className="text-sm text-destructive">{saveErrorMessage(createOrganizer.error)}</p>
        ) : null}
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Lineup</legend>
        {djs.data && djs.data.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {djs.data.map((dj) => (
              <label
                key={dj.id}
                className="flex h-11 items-center gap-2 rounded-lg border border-input px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-muted"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={draft.djIds.includes(dj.id)}
                  onChange={(e) => toggleDj(dj.id, e.target.checked)}
                />
                {dj.name}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Ingen DJs oprettet endnu.</p>
        )}
        <div className="flex gap-2">
          <Input
            aria-label="Ny DJ"
            placeholder="Ny DJ"
            className="h-11 text-base"
            value={newDj}
            onChange={(e) => setNewDj(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={newDj.trim() === "" || createDj.isPending}
            onClick={() => createDj.mutate(newDj.trim())}
          >
            Tilføj DJ
          </Button>
        </div>
        {createDj.isError ? <p className="text-sm text-destructive">{saveErrorMessage(createDj.error)}</p> : null}
      </fieldset>

      {onRemove ? (
        <Button type="button" variant="ghost" className="h-11 justify-self-start" onClick={onRemove}>
          <Trash2Icon aria-hidden /> Fjern event
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Creates an opening day: date (default the current driftsdato), age limit (suggested from
 * the weekday), entrance price and events. Used by /aftener/ny and by the registration page
 * when the night does not exist yet.
 */
export function OpeningDayForm({
  initialDate,
  lockDate,
  onCreated,
}: {
  initialDate?: string;
  /** Fix the date (the registration page already knows it). */
  lockDate?: boolean;
  onCreated: (date: string) => void;
}) {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(initialDate ?? driftsdato());
  // null = follow the suggestion for the chosen date; a number = the user's own choice.
  const [ageLimitOverride, setAgeLimitOverride] = useState<number | null>(null);
  const [entrancePriceOre, setEntrancePriceOre] = useState<number | null>(null);
  const [events, setEvents] = useState<EventDraft[]>([]);

  const dateIsValid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const suggested = dateIsValid ? suggestAgeLimit(date) : 18;
  const ageLimit = ageLimitOverride ?? suggested;

  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/opening-days", {
          body: {
            date,
            ageLimit,
            entrancePriceOre,
            events: events.filter((e) => e.name.trim() !== "").map(toEventInput),
          },
        }),
      ),
    onSuccess: async (day) => {
      await queryClient.invalidateQueries({ queryKey: ["opening-day"] });
      onCreated(day.date);
    },
  });

  const errors = fieldErrors(create.error);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dateIsValid) return;
    create.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="odf-date">Dato</Label>
          <Input
            id="odf-date"
            type="date"
            required
            disabled={lockDate}
            className="h-11 text-base"
            value={date}
            aria-invalid={errors.date ? true : undefined}
            onChange={(e) => setDate(e.target.value)}
          />
          {errors.date ? <p className="text-sm text-destructive">{errors.date}</p> : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="odf-age">Aldersgrænse (år)</Label>
          <Input
            id="odf-age"
            inputMode="numeric"
            className="h-11 text-base"
            value={String(ageLimit)}
            aria-invalid={errors.ageLimit ? true : undefined}
            onChange={(e) => {
              const n = Number(e.target.value.replace(/\D/g, ""));
              setAgeLimitOverride(e.target.value.trim() === "" ? null : n);
            }}
          />
          <p className="text-sm text-muted-foreground">Foreslået ud fra ugedagen: {suggested} år.</p>
          {errors.ageLimit ? <p className="text-sm text-destructive">{errors.ageLimit}</p> : null}
        </div>
        <AmountInput
          label="Entrépris"
          valueOre={entrancePriceOre}
          onChange={setEntrancePriceOre}
          error={errors.entrancePriceOre}
        />
      </div>

      <div className="grid gap-3">
        <h2 className="text-lg font-semibold">Events</h2>
        {events.length === 0 ? <p className="text-sm text-muted-foreground">Ingen events tilføjet endnu.</p> : null}
        {events.map((draft, index) => (
          <EventEditor
            key={draft.key}
            idPrefix={`odf-event-${index}`}
            draft={draft}
            onChange={(next) => setEvents((list) => list.map((e) => (e.key === draft.key ? next : e)))}
            onRemove={() => setEvents((list) => list.filter((e) => e.key !== draft.key))}
          />
        ))}
        <Button
          type="button"
          variant="outline"
          className="h-11 justify-self-start"
          onClick={() => setEvents((list) => [...list, newEventDraft()])}
        >
          <PlusIcon aria-hidden /> Tilføj event
        </Button>
      </div>

      {create.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Aftenen blev ikke oprettet</AlertTitle>
          <AlertDescription>{saveErrorMessage(create.error)}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" size="lg" className="h-11" disabled={create.isPending || !dateIsValid}>
        {create.isPending ? "Opretter…" : "Opret aftenen"}
      </Button>
    </form>
  );
}
