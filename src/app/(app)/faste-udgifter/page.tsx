"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ChevronLeftIcon, ChevronRightIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/forms/amount-input";
import { NativeSelect } from "@/components/forms/native-select";
import { Money } from "@/components/money";
import { ErrorState, Forbidden, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { BUSINESS_TIME_ZONE, driftsdato } from "@/lib/driftsdato";
import { formatCount, formatMonth } from "@/lib/format";
import { formatOre } from "@/lib/money";

// Fixed costs per month (US-02, FR-037): rent, insurance and the like. The month's total is
// split evenly on its opening days and gives each evening its share of the fixed costs.

type FixedCost = components["schemas"]["FixedCost"];
type FixedCostMonth = components["schemas"]["FixedCostMonth"];

const YEAR_MONTH = /^\d{4}-\d{2}$/;
/** Marks a client-side check that stopped the save; the fields already show why. */
const LOCAL_VALIDATION = "local-validation";

const fixedCostsKey = (month: string) => ["fixed-costs", month] as const;
const CATEGORIES_KEY = ["expense-categories"] as const;

const timestampFormat = new Intl.DateTimeFormat("da-DK", {
  timeZone: BUSINESS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function isLocalValidation(error: unknown): boolean {
  return error instanceof Error && error.message === LOCAL_VALIDATION;
}

/** 2026-01 and +1 → 2026-02; 2026-01 and −1 → 2025-12 */
function shiftMonth(yearMonth: string, delta: number): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("da-DK") + text.slice(1);
}

/** A changed fixed cost changes the share – and the full result – of every evening in the month. */
async function refreshAfterChange(queryClient: QueryClient, month: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: fixedCostsKey(month) }),
    queryClient.invalidateQueries({ queryKey: ["result"] }),
    queryClient.invalidateQueries({ queryKey: ["period-report"] }),
  ]);
}

export default function FixedCostsPage() {
  const { data: user } = useCurrentUser();
  const [month, setMonth] = useState(() => driftsdato().slice(0, 7));

  if (!user) return <Loading />;
  // Fixed costs are for the manager only (contracts/README.md).
  if (user.role !== "manager") return <Forbidden />;

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Faste udgifter</h1>
          <p className="text-muted-foreground">Fordeles ligeligt på månedens åbningsdage.</p>
        </div>
        <div className="flex items-end gap-1">
          <Button
            variant="outline"
            className="h-11"
            aria-label="Forrige måned"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <div className="grid gap-1.5">
            <Label htmlFor="fixed-cost-month">Måned</Label>
            <Input
              id="fixed-cost-month"
              type="month"
              required
              className="h-11 text-base"
              value={month}
              onChange={(e) => {
                if (YEAR_MONTH.test(e.target.value)) setMonth(e.target.value);
              }}
            />
          </div>
          <Button
            variant="outline"
            className="h-11"
            aria-label="Næste måned"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
      </header>

      <MonthView key={month} month={month} />
    </div>
  );
}

function MonthView({ month }: { month: string }) {
  const costs = useQuery({
    queryKey: fixedCostsKey(month),
    queryFn: () => unwrap(api.GET("/fixed-costs", { params: { query: { month } } })),
  });

  if (costs.isPending) return <Loading />;
  if (costs.isError) return <ErrorState error={costs.error} onRetry={() => costs.refetch()} />;

  const m = costs.data;
  const extraOre = m.openingDayCount > 0 ? m.totalOre % m.openingDayCount : 0;
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{capitalize(formatMonth(m.month))}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <dl className="grid gap-3 sm:grid-cols-3">
            <Stat label="Faste udgifter i alt">
              <Money ore={m.totalOre} />
            </Stat>
            <Stat label="Åbningsdage i måneden">{formatCount(m.openingDayCount)}</Stat>
            <Stat label="Andel pr. åbningsdag">
              <Money ore={m.sharePerDayOre} />
            </Stat>
          </dl>
          {m.sharePerDayOre === null ? (
            <p className="text-sm text-muted-foreground">
              Måneden har ingen åbningsdage endnu, så der er ingen andel at fordele.
            </p>
          ) : extraOre > 0 ? (
            <p className="text-sm text-muted-foreground">
              De første {extraOre} åbningsdage får 1 øre ekstra, så andelene summer præcist til månedens beløb.
            </p>
          ) : null}
          <FixedCostList month={m} />
        </CardContent>
      </Card>

      <NewFixedCostForm month={m} />
    </>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 rounded-lg bg-muted/50 p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{children}</dd>
    </div>
  );
}

// ---- The month's list

function FixedCostList({ month }: { month: FixedCostMonth }) {
  if (month.items.length === 0) {
    return <p className="text-muted-foreground">Ingen faste udgifter er registreret for måneden.</p>;
  }
  return (
    <ul aria-label="Månedens faste udgifter" className="grid gap-2">
      {month.items.map((item) => (
        <FixedCostRow key={item.id} item={item} />
      ))}
    </ul>
  );
}

function FixedCostRow({ item }: { item: FixedCost }) {
  const [editing, setEditing] = useState(false);
  const label = `${item.category.name} ${formatOre(item.amountOre)}`;

  if (editing) {
    return (
      <li className="rounded-lg border border-border p-3">
        <EditFixedCostForm item={item} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border p-3">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-medium">{item.category.name}</span>
        {item.note ? <span className="text-sm">{item.note}</span> : null}
        <span className="text-xs text-muted-foreground">
          Senest rettet af {item.updatedBy.displayName ?? item.updatedBy.username},{" "}
          {timestampFormat.format(new Date(item.updatedAt))}
        </span>
      </div>
      <Money ore={item.amountOre} className="font-medium" />
      <div className="flex gap-1">
        <Button variant="outline" className="h-11" aria-label={`Ret ${label}`} onClick={() => setEditing(true)}>
          <PencilIcon aria-hidden /> Ret
        </Button>
        <DeleteFixedCostButton item={item} label={label} />
      </div>
    </li>
  );
}

function DeleteFixedCostButton({ item, label }: { item: FixedCost; label: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/fixed-costs/{fixedCostId}", { params: { path: { fixedCostId: item.id } } })),
    onSuccess: async () => {
      await refreshAfterChange(queryClient, item.month);
      setOpen(false);
      toast.success("Den faste udgift er slettet.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="h-11" aria-label={`Slet ${label}`} onClick={() => setOpen(true)}>
        <Trash2Icon aria-hidden /> Slet
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Slet den faste udgift?</DialogTitle>
          <DialogDescription>
            {label} slettes fra {formatMonth(item.month)}. Andelen pr. åbningsdag bliver mindre, og sletningen står i
            historikken.
          </DialogDescription>
        </DialogHeader>
        {remove.isError ? <p className="text-sm text-destructive">{saveErrorMessage(remove.error)}</p> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" className="h-11">
              Annullér
            </Button>
          </DialogClose>
          <Button variant="destructive" className="h-11" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? "Sletter…" : "Slet fast udgift"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NoteInput({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: string;
  onChange: (text: string) => void;
  error?: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Note</Label>
      <Input
        id={id}
        className="h-11 text-base"
        maxLength={200}
        value={value}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

// ---- Correct the amount or the note

function EditFixedCostForm({ item, onDone }: { item: FixedCost; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [amountOre, setAmountOre] = useState<number | null>(item.amountOre);
  const [note, setNote] = useState(item.note ?? "");
  const [problems, setProblems] = useState<Record<string, string>>({});
  const prefix = `edit-fixed-cost-${item.id}`;

  const save = useMutation({
    mutationFn: async () => {
      if (amountOre === null) {
        setProblems({ amountOre: "Skriv et beløb." });
        throw new Error(LOCAL_VALIDATION);
      }
      setProblems({});

      // Send only what changed, so the history shows exactly the correction.
      const body: components["schemas"]["FixedCostUpdate"] = {};
      const text = note.trim() === "" ? null : note.trim();
      if (amountOre !== item.amountOre) body.amountOre = amountOre;
      if (text !== item.note) body.note = text;
      if (Object.keys(body).length === 0) return null;
      return unwrap(api.PATCH("/fixed-costs/{fixedCostId}", { params: { path: { fixedCostId: item.id } }, body }));
    },
    onSuccess: async (saved) => {
      if (saved) {
        await refreshAfterChange(queryClient, item.month);
        toast.success("Den faste udgift er rettet.");
      }
      onDone();
    },
    onError: (error) => {
      if (!isLocalValidation(error)) setProblems((current) => ({ ...current, ...fieldErrors(error) }));
    },
  });

  return (
    <form
      aria-label={`Ret ${item.category.name}`}
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <p className="font-medium">{item.category.name}</p>
      <AmountInput
        id={`${prefix}-amount`}
        label="Beløb for måneden"
        valueOre={amountOre}
        onChange={setAmountOre}
        error={problems.amountOre}
      />
      <NoteInput id={`${prefix}-note`} value={note} onChange={setNote} error={problems.note} />
      {save.isError && !isLocalValidation(save.error) ? (
        <Alert variant="destructive">
          <AlertTitle>Den faste udgift blev ikke rettet</AlertTitle>
          <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={save.isPending}>
          {save.isPending ? "Gemmer…" : "Gem rettelse"}
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={onDone}>
          Annullér
        </Button>
      </div>
    </form>
  );
}

// ---- New fixed cost for the month

function NewFixedCostForm({ month }: { month: FixedCostMonth }) {
  // A new key resets every field (also the amount's own text) after a save.
  const [formKey, setFormKey] = useState(0);
  return <NewFixedCostFields key={formKey} month={month} onSaved={() => setFormKey((k) => k + 1)} />;
}

function NewFixedCostFields({ month, onSaved }: { month: FixedCostMonth; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const categories = useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: () => unwrap(api.GET("/expense-categories", { params: { query: {} } })),
  });
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [amountOre, setAmountOre] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [problems, setProblems] = useState<Record<string, string>>({});

  // Only the group "fixed" (FR-037). A category the month already has is corrected in the list.
  const used = new Set(month.items.map((item) => item.category.id));
  const choices = (categories.data ?? []).filter((c) => c.group === "fixed" && !c.isHidden && !used.has(c.id));

  const save = useMutation({
    mutationFn: async () => {
      const found: Record<string, string> = {};
      if (categoryId === null) found.categoryId = "Vælg en kategori.";
      if (amountOre === null) found.amountOre = "Skriv et beløb.";
      setProblems(found);
      if (categoryId === null || amountOre === null) throw new Error(LOCAL_VALIDATION);

      return unwrap(
        api.POST("/fixed-costs", {
          body: { month: month.month, categoryId, amountOre, note: note.trim() === "" ? null : note.trim() },
        }),
      );
    },
    onSuccess: async () => {
      await refreshAfterChange(queryClient, month.month);
      toast.success("Den faste udgift er gemt.");
      onSaved();
    },
    onError: (error) => {
      if (!isLocalValidation(error)) setProblems((current) => ({ ...current, ...fieldErrors(error) }));
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrér fast udgift</CardTitle>
        <CardDescription>For {formatMonth(month.month)}.</CardDescription>
      </CardHeader>
      <CardContent>
        {categories.isError ? (
          <ErrorState error={categories.error} onRetry={() => categories.refetch()} />
        ) : categories.data && choices.length === 0 ? (
          <p className="text-muted-foreground">
            Alle kategorier for faste udgifter er registreret for måneden. Ret beløbet i listen ovenfor.
          </p>
        ) : (
          <form aria-label="Registrér fast udgift" className="grid gap-4" onSubmit={submit} noValidate>
            <div className="grid gap-1.5">
              <Label htmlFor="new-fixed-cost-category">Kategori</Label>
              <NativeSelect
                id="new-fixed-cost-category"
                value={categoryId ?? ""}
                aria-invalid={problems.categoryId ? true : undefined}
                onChange={(e) => setCategoryId(e.target.value === "" ? null : Number(e.target.value))}
              >
                <option value="">Vælg kategori</option>
                {choices.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </NativeSelect>
              {problems.categoryId ? <p className="text-sm text-destructive">{problems.categoryId}</p> : null}
            </div>
            <AmountInput
              label="Beløb for måneden"
              valueOre={amountOre}
              onChange={setAmountOre}
              error={problems.amountOre}
            />
            <NoteInput id="new-fixed-cost-note" value={note} onChange={setNote} error={problems.note} />
            {save.isError && !isLocalValidation(save.error) ? (
              <Alert variant="destructive">
                <AlertTitle>Den faste udgift blev ikke gemt</AlertTitle>
                <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" size="lg" className="h-11" disabled={save.isPending}>
              {save.isPending ? "Gemmer…" : "Gem fast udgift"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
