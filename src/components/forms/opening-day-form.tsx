"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronsUpDownIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AmountInput } from "@/components/forms/amount-input";
import { NameSearch } from "@/components/forms/name-search";
import { NativeSelect } from "@/components/forms/native-select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CommandItem } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import { driftsdato } from "@/lib/driftsdato";
import { suggestAgeLimit } from "@/lib/opening-day";
import type { components } from "@/lib/api/schema";
import { cn } from "@/lib/utils";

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
/** At most this many DJs per event (contracts/openapi.yaml, EventInput.djIds). */
const MAX_LINEUP = 20;

/**
 * The organizer, chosen from the list or created from the same field (FR-005). A button in the
 * combobox role that opens a search; the name of the chosen organizer is its value.
 */
function OrganizerField({
  id,
  organizerId,
  onChange,
}: {
  id: string;
  organizerId: number | null;
  onChange: (organizerId: number | null) => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const organizers = useQuery({
    queryKey: ORGANIZERS_KEY,
    queryFn: () => unwrap(api.GET("/organizers", { params: { query: {} } })),
  });
  const chosen = organizerId === null ? undefined : organizers.data?.find((o) => o.id === organizerId);

  async function create(name: string) {
    try {
      return await unwrap(api.POST("/organizers", { body: { name } }));
    } finally {
      // The list gets the new name, also when someone else created it in the meantime (409).
      await queryClient.invalidateQueries({ queryKey: ORGANIZERS_KEY });
    }
  }

  function choose(next: number | null) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className="grid gap-1.5">
      <Label id={`${id}-label`} htmlFor={id}>
        Arrangør
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-labelledby={`${id}-label`}
            className="h-11 w-full justify-between px-2.5 text-base font-normal md:text-sm"
          >
            <span className={cn("min-w-0 truncate", chosen === undefined && "text-muted-foreground")}>
              {organizerId === null ? "Ingen arrangør" : (chosen?.name ?? "Henter…")}
            </span>
            <ChevronsUpDownIcon aria-hidden className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Vælg arrangør"
          className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        >
          <NameSearch
            label="Søg arrangør"
            listLabel="Arrangører"
            emptyText="Ingen arrangører fundet."
            items={organizers.data}
            selectedId={organizerId}
            before={
              <CommandItem
                value="Ingen arrangør"
                data-checked={organizerId === null}
                className="min-h-11 text-muted-foreground"
                onSelect={() => choose(null)}
              >
                Ingen arrangør
              </CommandItem>
            }
            onSelect={(organizer) => choose(organizer.id)}
            create={create}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

/**
 * The lineup in the order the DJs play: DJs chosen from the list or created from the same field
 * (FR-005), each with a button that takes it off again.
 */
function LineupField({ id, djIds, onChange }: { id: string; djIds: number[]; onChange: (djIds: number[]) => void }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const djs = useQuery({
    queryKey: DJS_KEY,
    queryFn: () => unwrap(api.GET("/djs", { params: { query: {} } })),
  });
  const names = new Map((djs.data ?? []).map((dj) => [dj.id, dj.name]));
  const available = djs.data?.filter((dj) => !djIds.includes(dj.id));
  const full = djIds.length >= MAX_LINEUP;

  async function create(name: string) {
    try {
      return await unwrap(api.POST("/djs", { body: { name } }));
    } finally {
      await queryClient.invalidateQueries({ queryKey: DJS_KEY });
    }
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Lineup</legend>
      {djIds.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ingen DJs tilføjet endnu.</p>
      ) : (
        <ul aria-label="Lineup" className="flex flex-wrap gap-2">
          {djIds.map((djId) => {
            const name = names.get(djId) ?? "…";
            return (
              <li
                key={djId}
                className="flex h-11 max-w-full items-center gap-1 rounded-lg border border-input pr-1 pl-3 text-sm"
              >
                <span className="min-w-0 truncate">{name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  aria-label={`Fjern ${name} fra lineup`}
                  onClick={() => onChange(djIds.filter((x) => x !== djId))}
                >
                  <XIcon aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" className="h-11 justify-self-start" disabled={full}>
            <PlusIcon aria-hidden /> Tilføj DJ
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" aria-label="Tilføj DJ til lineup" className="w-72 max-w-[calc(100vw-2rem)] p-0">
          <NameSearch
            label="Søg DJ"
            listLabel="DJs"
            emptyText="Ingen DJs fundet."
            items={available}
            allItems={djs.data}
            unavailableText={(dj) => `${dj.name} er allerede i lineup.`}
            onSelect={(dj) => {
              onChange([...djIds, dj.id]);
              setOpen(false);
            }}
            create={create}
          />
        </PopoverContent>
      </Popover>
      {full ? <p className="text-sm text-muted-foreground">Højst {MAX_LINEUP} DJs pr. event.</p> : null}
    </fieldset>
  );
}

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

      <OrganizerField
        id={`${idPrefix}-organizer`}
        organizerId={draft.organizerId}
        onChange={(organizerId) => onChange({ ...draft, organizerId })}
      />
      <LineupField
        id={`${idPrefix}-add-dj`}
        djIds={draft.djIds}
        onChange={(djIds) => onChange({ ...draft, djIds })}
      />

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
