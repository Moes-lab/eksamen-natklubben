"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { EntityStatsView } from "@/components/entity-stats";
import {
  CheckboxField,
  DateField,
  PeriodMessage,
  SearchField,
  dateParam,
  periodError,
  useUrlParams,
} from "@/components/filters";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyList, ErrorState, Forbidden, Loading } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { DJ_ORIGIN_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";

// Organizers and DJs (US-19, US-23, FR-025): a searchable list where new ones can be added,
// and per organizer or DJ the key figures for its earlier evenings with links to each evening
// and its night report. Manager and booker only, like the key figures (contracts/README.md).

type DjOrigin = components["schemas"]["DjOrigin"];
type EntityStats = components["schemas"]["EntityStats"];

export type DirectoryKind = "organizer" | "dj";

const TEXT = {
  organizer: {
    title: "Arrangører",
    one: "arrangør",
    heading: "Arrangør",
    base: "/arrangorer",
    intro: "Vælg en arrangør for at se nøgletal og aftenerne med arrangøren.",
    empty: "Ingen arrangører fundet.",
    notFound: "Arrangøren findes ikke.",
    searchParam: "organizerId",
  },
  dj: {
    title: "DJs",
    one: "DJ",
    heading: "DJ",
    base: "/djs",
    intro: "Vælg en DJ for at se nøgletal og aftenerne med DJ'en.",
    empty: "Ingen DJs fundet.",
    notFound: "DJ'en findes ikke.",
    searchParam: "djId",
  },
} as const;

/** The same keys as the pickers on the other pages, so a new name shows up everywhere. */
const LIST_KEY = { organizer: "organizers", dj: "djs" } as const;

function useAllowed(): "loading" | boolean {
  const { data: user } = useCurrentUser();
  if (!user) return "loading";
  return user.role === "manager" || user.role === "booker";
}

type ListItem = { id: number; name: string; origin?: DjOrigin | null };

async function fetchList(kind: DirectoryKind, q: string): Promise<ListItem[]> {
  const query = { q: q === "" ? undefined : q };
  return kind === "organizer"
    ? unwrap(api.GET("/organizers", { params: { query } }))
    : unwrap(api.GET("/djs", { params: { query } }));
}

// ---- The list

export function DirectoryListPage({ kind }: { kind: DirectoryKind }) {
  const allowed = useAllowed();
  if (allowed === "loading") return <Loading />;
  if (!allowed) return <Forbidden />;
  // useSearchParams needs a Suspense boundary around it for the build.
  return (
    <Suspense fallback={<Loading />}>
      <DirectoryList kind={kind} />
    </Suspense>
  );
}

function DirectoryList({ kind }: { kind: DirectoryKind }) {
  const text = TEXT[kind];
  const [params, setParams] = useUrlParams();
  const q = params.get("q")?.trim() ?? "";
  const list = useQuery({
    queryKey: q === "" ? [LIST_KEY[kind]] : [LIST_KEY[kind], q],
    queryFn: () => fetchList(kind, q),
  });

  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">{text.title}</h1>
        <p className="text-muted-foreground">{text.intro}</p>
      </header>

      <CreateForm kind={kind} />

      <div className="max-w-sm">
        <SearchField
          id="directory-q"
          label="Søg i navn"
          placeholder="Del af navnet"
          value={q}
          onChange={(next) => setParams({ q: next })}
        />
      </div>

      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.data.length === 0 ? (
        <Card>
          <EmptyList>{text.empty}</EmptyList>
        </Card>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label={text.title}>
          {list.data.map((item) => (
            <li key={item.id}>
              <Link
                href={`${text.base}/${item.id}`}
                className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border p-3 font-medium outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {item.name}
                {item.origin ? <Badge variant="outline">{DJ_ORIGIN_LABELS[item.origin]}</Badge> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CreateForm({ kind }: { kind: DirectoryKind }) {
  const text = TEXT[kind];
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [origin, setOrigin] = useState<DjOrigin | "">("");

  const create = useMutation({
    mutationFn: (input: { name: string; origin: DjOrigin | null }) =>
      kind === "organizer"
        ? unwrap(api.POST("/organizers", { body: { name: input.name } }))
        : unwrap(api.POST("/djs", { body: input })),
    onSuccess: async (created) => {
      setName("");
      setOrigin("");
      toast.success(`${created.name} er oprettet.`);
      await queryClient.invalidateQueries({ queryKey: [LIST_KEY[kind]] });
    },
  });

  // A name that is taken (409) or not valid (422) is said at the field.
  const nameError = create.isError ? (fieldErrors(create.error).name ?? saveErrorMessage(create.error)) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed !== "") create.mutate({ name: trimmed, origin: origin === "" ? null : origin });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Opret {text.one}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3" aria-label={`Opret ${text.one}`}>
          <div className="grid min-w-56 flex-1 gap-1.5 sm:max-w-sm">
            <Label htmlFor="directory-new-name">Navn</Label>
            <Input
              id="directory-new-name"
              className="h-11 text-base"
              maxLength={120}
              autoComplete="off"
              value={name}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "directory-new-error" : undefined}
              onChange={(e) => {
                setName(e.target.value);
                if (create.isError) create.reset();
              }}
            />
          </div>
          {kind === "dj" ? (
            <div className="grid min-w-44 gap-1.5">
              <Label htmlFor="directory-new-origin">Lokal eller international</Label>
              <NativeSelect
                id="directory-new-origin"
                value={origin}
                onChange={(e) => setOrigin(e.target.value as DjOrigin | "")}
              >
                <option value="">Ikke angivet</option>
                <option value="local">{DJ_ORIGIN_LABELS.local}</option>
                <option value="international">{DJ_ORIGIN_LABELS.international}</option>
              </NativeSelect>
            </div>
          ) : null}
          <Button type="submit" size="lg" className="h-11" disabled={create.isPending || name.trim() === ""}>
            {create.isPending ? "Opretter…" : "Opret"}
          </Button>
          {nameError ? (
            <p id="directory-new-error" role="alert" className="basis-full text-sm font-medium text-destructive">
              {nameError}
            </p>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

// ---- Key figures for one organizer or DJ

type StatsFilter = { from: string | null; to: string | null; excludeSpecial: boolean };
type StatsView = { name: string; origin: DjOrigin | null; stats: EntityStats };

async function fetchStats(kind: DirectoryKind, id: number, filter: StatsFilter): Promise<StatsView> {
  const query = {
    from: filter.from ?? undefined,
    to: filter.to ?? undefined,
    excludeSpecial: filter.excludeSpecial || undefined,
  };
  if (kind === "organizer") {
    const { organizer, ...stats } = await unwrap(
      api.GET("/organizers/{organizerId}/stats", { params: { path: { organizerId: id }, query } }),
    );
    return { name: organizer.name, origin: null, stats };
  }
  const { dj, ...stats } = await unwrap(api.GET("/djs/{djId}/stats", { params: { path: { djId: id }, query } }));
  return { name: dj.name, origin: dj.origin, stats };
}

export function DirectoryStatsPage({ kind, id }: { kind: DirectoryKind; id: number | null }) {
  const allowed = useAllowed();
  if (allowed === "loading") return <Loading />;
  if (!allowed) return <Forbidden />;
  if (id === null) {
    return (
      <div className="grid gap-4">
        <BackLink kind={kind} />
        <Card>
          <EmptyList>{TEXT[kind].notFound}</EmptyList>
        </Card>
      </div>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      <DirectoryStats kind={kind} id={id} />
    </Suspense>
  );
}

function BackLink({ kind }: { kind: DirectoryKind }) {
  return (
    <Link href={TEXT[kind].base} className="justify-self-start text-sm underline-offset-4 hover:underline">
      ← {TEXT[kind].title}
    </Link>
  );
}

function DirectoryStats({ kind, id }: { kind: DirectoryKind; id: number }) {
  const text = TEXT[kind];
  const [params, setParams] = useUrlParams();
  const filter: StatsFilter = {
    from: dateParam(params.get("from")),
    to: dateParam(params.get("to")),
    excludeSpecial: params.get("excludeSpecial") === "true",
  };
  const invalidPeriod = periodError(filter.from, filter.to);

  const stats = useQuery({
    queryKey: [`${kind}-stats`, id, filter],
    enabled: invalidPeriod === null,
    queryFn: () => fetchStats(kind, id, filter),
    // While a new filter loads, keep this organizer's or DJ's figures on screen (dimmed).
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === id ? previous : undefined),
    // The figures are read on every visit, so new registrations count at once.
    staleTime: 0,
  });

  return (
    <div className="grid gap-4">
      <BackLink kind={kind} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{stats.data?.name ?? text.heading}</h1>
          {stats.data?.origin ? <Badge variant="outline">{DJ_ORIGIN_LABELS[stats.data.origin]}</Badge> : null}
        </div>
        {/* The search also finds the planned evenings (SC-011). */}
        <Link
          href={`/aftener?${text.searchParam}=${id}`}
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")}
        >
          Alle aftener i søgningen
        </Link>
      </header>

      <section aria-label="Filtre" className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-3">
        <DateField
          id="stats-from"
          label="Fra"
          value={filter.from ?? ""}
          invalid={invalidPeriod !== null}
          onChange={(from) => setParams({ from })}
        />
        <DateField
          id="stats-to"
          label="Til"
          value={filter.to ?? ""}
          invalid={invalidPeriod !== null}
          onChange={(to) => setParams({ to })}
        />
        <CheckboxField
          label="Udelad særlige forhold"
          checked={filter.excludeSpecial}
          onChange={(checked) => setParams({ excludeSpecial: checked ? "true" : null })}
        />
        <div className="col-span-full empty:hidden">
          <PeriodMessage message={invalidPeriod} />
        </div>
      </section>

      {invalidPeriod ? null : stats.isPending ? (
        <Loading />
      ) : stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => stats.refetch()} />
      ) : (
        <div
          aria-busy={stats.isFetching}
          className={cn("transition-opacity", stats.isPlaceholderData && "opacity-60")}
        >
          <EntityStatsView stats={stats.data.stats} />
        </div>
      )}
    </div>
  );
}
