"use client";

import { useMutation } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { saveErrorMessage } from "@/lib/api/field-errors";

// A searchable list of names with "Opret «…»" for a name that is not in it (FR-005), used for
// the organizer and the lineup of an event. Names are compared without regard to capitals and
// extra spaces, so a name typed with other capitals finds the existing one instead of creating
// it again, and the name is spelled the same everywhere.
//
// The list is filtered here rather than by cmdk: on a part of the name, like the name search of
// the API, in name order and with "Opret «…»" last. cmdk's own sorting scores an option that
// appears in the same render as the search against the search before it, so "Opret «…»" could
// come first and be the option Enter picks.

export type Named = { id: number; name: string };

/** Organizer and DJ names (contracts/openapi.yaml, OrganizerInput/DjInput). */
const NAME_MAX = 120;

/** "  V10   Crew A " → "V10 Crew A" */
function normalizeName(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** "  V10   Crew A " → "v10 crew a", to compare names */
function nameKey(text: string): string {
  return normalizeName(text).toLocaleLowerCase("da-DK");
}

/** The cmdk value of a name's option */
const optionValue = (item: Named) => `name-${item.id}`;

export function NameSearch<T extends Named>({
  label,
  listLabel,
  emptyText,
  items,
  allItems = items,
  unavailableText,
  selectedId = null,
  before,
  onSelect,
  create,
}: {
  /** The search field's accessible name, e.g. "Søg arrangør" */
  label: string;
  /** The list's accessible name, e.g. "Arrangører" */
  listLabel: string;
  emptyText: string;
  /** The names that can be chosen, in name order; undefined while they load */
  items: T[] | undefined;
  /** All the names, to tell whether a typed name exists already (default: `items`) */
  allItems?: T[];
  /** What to say when the typed name exists but cannot be chosen, e.g. it is in the lineup already */
  unavailableText?: (item: T) => string;
  selectedId?: number | null;
  /** Options before the names while nothing is typed, e.g. "Ingen arrangør" */
  before?: ReactNode;
  onSelect: (item: T) => void;
  /** Creates the name and returns it */
  create: (name: string) => Promise<T>;
}) {
  const [search, setSearch] = useState("");
  const name = normalizeName(search);
  const key = nameKey(search);
  const matches = key === "" ? items : items?.filter((item) => nameKey(item.name).includes(key));
  const existing = key === "" ? undefined : allItems?.find((item) => nameKey(item.name) === key);
  // Not while the names load: the name might be there already.
  const canCreate = key !== "" && allItems !== undefined && existing === undefined;
  const selected = selectedId === null ? undefined : items?.find((item) => item.id === selectedId);

  const createName = useMutation({
    mutationFn: create,
    onSuccess: (item) => {
      setSearch("");
      onSelect(item);
    },
  });

  return (
    // The chosen name is the highlighted option when the list opens.
    <Command label={label} shouldFilter={false} defaultValue={selected ? optionValue(selected) : undefined}>
      <CommandInput
        value={search}
        onValueChange={(value) => {
          setSearch(value);
          createName.reset();
        }}
        maxLength={NAME_MAX}
        placeholder="Søg, eller skriv et nyt navn"
      />
      {createName.isError ? (
        <p role="alert" className="px-2 pt-2 text-sm text-destructive">
          {saveErrorMessage(createName.error)}
        </p>
      ) : null}
      <CommandList label={listLabel}>
        {matches === undefined ? (
          <Note>Henter…</Note>
        ) : matches.length === 0 ? (
          <Note>{existing && unavailableText ? unavailableText(existing) : emptyText}</Note>
        ) : null}
        {key === "" ? before : null}
        {matches?.map((item) => (
          <CommandItem
            key={item.id}
            value={optionValue(item)}
            data-checked={item.id === selectedId}
            className="min-h-11"
            onSelect={() => onSelect(item)}
          >
            <span className="min-w-0 truncate">{item.name}</span>
          </CommandItem>
        ))}
        {canCreate ? (
          <CommandItem
            value="create"
            disabled={createName.isPending}
            className="min-h-11"
            onSelect={() => createName.mutate(name)}
          >
            <PlusIcon aria-hidden />
            <span className="min-w-0 truncate">
              {createName.isPending ? `Opretter «${name}»…` : `Opret «${name}»`}
            </span>
          </CommandItem>
        ) : null}
      </CommandList>
    </Command>
  );
}

/** Text in the list that is not an option, like cmdk's Empty. */
function Note({ children }: { children: ReactNode }) {
  return (
    <div role="presentation" className="py-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
