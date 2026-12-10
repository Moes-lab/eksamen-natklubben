"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/forms/amount-input";
import { NativeSelect } from "@/components/forms/native-select";
import { Money } from "@/components/money";
import { ErrorState, Forbidden, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { api, unwrap, type Role } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { addDays, isoWeekday } from "@/lib/driftsdato";
import { EXPENSE_GROUP_LABELS } from "@/lib/format";
import { formatOre } from "@/lib/money";
import { cn } from "@/lib/utils";

// Expenses for an evening (US-20, US-07): the booker registers artist expenses, the
// manager all expenses, also after the evening. Totals come from the server.

type Expense = components["schemas"]["Expense"];
type ExpenseCategory = components["schemas"]["ExpenseCategory"];

const WEEKDAYS = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"];
/** At most 7 evenings in all (FR-012, Å-08): this one and 6 others. */
const MAX_OTHER_EVENINGS = 6;
/** Marks a client-side check that stopped the save; the fields already show why. */
const LOCAL_VALIDATION = "local-validation";

/** 2026-12-05 → 05.12.2026 */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

function dayLabel(iso: string): string {
  return `${WEEKDAYS[isoWeekday(iso) - 1]} ${formatDate(iso)}`;
}

function isLocalValidation(error: unknown): boolean {
  return error instanceof Error && error.message === LOCAL_VALIDATION;
}

const expensesKey = (date: string) => ["expenses", date] as const;
const CATEGORIES_KEY = ["expense-categories"] as const;
const DJS_KEY = ["djs"] as const;

export default function ExpensesPage() {
  const { dato } = useParams<{ dato: string }>();
  const { data: user } = useCurrentUser();
  const day = useQuery({
    queryKey: ["opening-day", dato],
    queryFn: () => unwrap(api.GET("/opening-days/{date}", { params: { path: { date: dato } } })),
    enabled: !!user && user.role !== "shift_manager",
  });

  if (user?.role === "shift_manager") return <Forbidden />;
  if (!user || day.isPending) return <Loading />;
  if (day.isError) return <ErrorState error={day.error} onRetry={() => day.refetch()} />;

  const d = day.data;
  // The booker may only change expenses while the evening is planned (Å-04).
  const readOnly = user.role === "booker" && d.status === "closed";

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold">Udgifter {formatDate(d.date)}</h1>
        <Badge variant={d.status === "closed" ? "secondary" : "outline"}>
          {d.status === "closed" ? "Afsluttet" : "Planlagt"}
        </Badge>
        <Link href={`/aftener/${d.date}`} className={cn(buttonVariants({ variant: "ghost" }), "ml-auto h-11")}>
          Til aftenens side
        </Link>
      </header>

      {readOnly ? (
        <Alert>
          <AlertTitle>Aftenen er afsluttet</AlertTitle>
          <AlertDescription>Kun en manager kan ændre udgifterne nu.</AlertDescription>
        </Alert>
      ) : null}

      <ExpenseList date={d.date} role={user.role} readOnly={readOnly} />
      {readOnly ? null : <NewExpenseForm date={d.date} role={user.role} />}
    </div>
  );
}

// ---- List per category with sum

function ExpenseList({ date, role, readOnly }: { date: string; role: Role; readOnly: boolean }) {
  const expenses = useQuery({
    queryKey: expensesKey(date),
    queryFn: () => unwrap(api.GET("/opening-days/{date}/expenses", { params: { path: { date } } })),
  });

  if (expenses.isPending) return <Loading />;
  if (expenses.isError) return <ErrorState error={expenses.error} onRetry={() => expenses.refetch()} />;

  // Grouped per category in the server's order (group, then name).
  const byCategory: { category: Expense["category"]; items: Expense[]; sumOre: number }[] = [];
  for (const item of expenses.data.items) {
    let entry = byCategory.find((e) => e.category.id === item.category.id);
    if (!entry) {
      entry = { category: item.category, items: [], sumOre: 0 };
      byCategory.push(entry);
    }
    entry.items.push(item);
    entry.sumOre += item.amountOre;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Aftenens udgifter</CardTitle>
      </CardHeader>
      <CardContent data-testid="expense-list" className="grid gap-4">
        {role === "booker" ? (
          <p className="text-sm text-muted-foreground">Du ser kun artistudgifter.</p>
        ) : null}
        {byCategory.length === 0 ? (
          <p className="text-muted-foreground">Ingen udgifter er registreret endnu.</p>
        ) : (
          byCategory.map(({ category, items, sumOre }) => (
            <section
              key={category.id}
              aria-label={category.name}
              className="grid gap-2 border-b border-border pb-4 last:border-b-0 last:pb-0"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-medium">
                  {category.name}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({EXPENSE_GROUP_LABELS[category.group]})
                  </span>
                </h3>
                <Money ore={sumOre} className="font-medium" />
              </div>
              <ul className="grid gap-2">
                {items.map((item) => (
                  <ExpenseRow key={item.id} expense={item} role={role} readOnly={readOnly} />
                ))}
              </ul>
            </section>
          ))
        )}

        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg bg-muted p-3">
          <span className="font-medium">Aftenens udgifter i alt</span>
          <span data-testid="expenses-total" className="text-lg font-semibold">
            <Money ore={expenses.data.totalOre} />
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

function ExpenseRow({ expense, role, readOnly }: { expense: Expense; role: Role; readOnly: boolean }) {
  const [editing, setEditing] = useState(false);
  const label = `${expense.category.name} ${formatOre(expense.amountOre)}`;

  if (editing) {
    return (
      <li className="rounded-lg border border-border p-3">
        <EditExpenseForm expense={expense} role={role} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border p-3">
      <Money ore={expense.amountOre} className="font-medium" />
      <div className="grid min-w-0 flex-1 gap-0.5 text-sm">
        {expense.description ? <span>{expense.description}</span> : null}
        {expense.dj ? <span className="text-muted-foreground">DJ: {expense.dj.name}</span> : null}
        {expense.allocationGroupId ? (
          <span>
            {/* The badge's text may wrap when the row is narrow, so the card never cuts it off. */}
            <Badge variant="outline" className="h-auto whitespace-normal">
              Fordelt på flere aftener
            </Badge>
          </span>
        ) : null}
      </div>
      {readOnly ? null : (
        <div className="flex gap-1">
          <Button variant="outline" className="h-11" aria-label={`Ret ${label}`} onClick={() => setEditing(true)}>
            <PencilIcon aria-hidden /> Ret
          </Button>
          <DeleteExpenseButton expense={expense} label={label} />
        </div>
      )}
    </li>
  );
}

function DeleteExpenseButton({ expense, label }: { expense: Expense; label: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/expenses/{expenseId}", { params: { path: { expenseId: expense.id } } })),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: expensesKey(expense.date) });
      setOpen(false);
      toast.success("Udgiften er slettet.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="h-11" aria-label={`Slet ${label}`} onClick={() => setOpen(true)}>
        <Trash2Icon aria-hidden /> Slet
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Slet udgiften?</DialogTitle>
          <DialogDescription>
            {label} slettes fra aftenen. Sletningen står i historikken.
            {expense.allocationGroupId ? " Udgiften er fordelt på flere aftener; kun denne aftens del slettes." : ""}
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
            {remove.isPending ? "Sletter…" : "Slet udgift"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---- Shared fields

function useCategories() {
  return useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: () => unwrap(api.GET("/expense-categories", { params: { query: {} } })),
  });
}

function useDjs() {
  return useQuery({
    queryKey: DJS_KEY,
    queryFn: () => unwrap(api.GET("/djs", { params: { query: {} } })),
  });
}

/**
 * Category picker grouped by group. Fixed costs are registered per month elsewhere (FR-037),
 * so the group `fixed` is never offered. `current` keeps a hidden category selectable.
 */
function CategorySelect({
  id,
  value,
  onChange,
  categories,
  current,
  error,
}: {
  id: string;
  value: number | null;
  onChange: (id: number | null) => void;
  categories: ExpenseCategory[];
  current?: Expense["category"];
  error?: string;
}) {
  const usable = categories.filter((c) => c.group !== "fixed");
  if (current && !usable.some((c) => c.id === current.id)) {
    usable.push({ ...current, isHidden: true, isSystem: false, inUse: true });
  }
  const groups = [...new Set(usable.map((c) => c.group))];
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Kategori</Label>
      <NativeSelect
        id={id}
        value={value ?? ""}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      >
        <option value="">Vælg kategori</option>
        {groups.map((group) => (
          <optgroup key={group} label={EXPENSE_GROUP_LABELS[group]}>
            {usable
              .filter((c) => c.group === group)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </optgroup>
        ))}
      </NativeSelect>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function DjSelect({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: number | null;
  onChange: (id: number | null) => void;
  error?: string;
}) {
  const djs = useDjs();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>DJ</Label>
      <NativeSelect
        id={id}
        value={value ?? ""}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      >
        <option value="">Ingen DJ</option>
        {(djs.data ?? []).map((dj) => (
          <option key={dj.id} value={dj.id}>
            {dj.name}
          </option>
        ))}
      </NativeSelect>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function DescriptionInput({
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
      <Label htmlFor={id}>Beskrivelse</Label>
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

// ---- New expense (one evening or split on up to 7)

function NewExpenseForm({ date, role }: { date: string; role: Role }) {
  // A new key resets every field (also the amount's own text) after a save.
  const [formKey, setFormKey] = useState(0);
  return <NewExpenseFields key={formKey} date={date} role={role} onSaved={() => setFormKey((k) => k + 1)} />;
}

function NewExpenseFields({ date, role, onSaved }: { date: string; role: Role; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [amountOre, setAmountOre] = useState<number | null>(null);
  const [description, setDescription] = useState("");
  const [djId, setDjId] = useState<number | null>(null);
  const [split, setSplit] = useState(false);
  const [otherDates, setOtherDates] = useState<string[]>([]);
  const [problems, setProblems] = useState<Record<string, string>>({});

  const nearby = useQuery({
    queryKey: ["opening-days", "near", date],
    queryFn: () =>
      unwrap(
        api.GET("/opening-days", {
          params: { query: { from: addDays(date, -31), to: addDays(date, 31), limit: 100 } },
        }),
      ),
    enabled: split,
  });

  const save = useMutation({
    mutationFn: async () => {
      const found: Record<string, string> = {};
      if (categoryId === null) found.categoryId = "Vælg en kategori.";
      if (amountOre === null) found.amountOre = "Skriv et beløb.";
      if (split && otherDates.length === 0) found.dates = "Vælg mindst én anden aften, eller fjern fordelingen.";
      setProblems(found);
      if (categoryId === null || amountOre === null || found.dates) throw new Error(LOCAL_VALIDATION);

      return unwrap(
        api.POST("/expenses", {
          body: {
            categoryId,
            amountOre,
            description: description.trim() === "" ? null : description.trim(),
            djId,
            dates: split ? [date, ...otherDates] : [date],
          },
        }),
      );
    },
    onSuccess: async (result) => {
      const dates = [...new Set(result.items.map((i) => i.date))];
      await Promise.all([
        ...dates.map((d) => queryClient.invalidateQueries({ queryKey: expensesKey(d) })),
        queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY }),
      ]);
      toast.success(
        result.items.length > 1 ? `Udgiften er fordelt på ${result.items.length} aftener.` : "Udgiften er gemt.",
      );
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

  function toggleDate(other: string, on: boolean) {
    setOtherDates((current) => (on ? [...current, other].sort() : current.filter((d) => d !== other)));
  }

  const candidates = (nearby.data?.items ?? [])
    .filter((d) => d.date !== date)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrér udgift</CardTitle>
      </CardHeader>
      <CardContent>
        <form aria-label="Registrér udgift" className="grid gap-4" onSubmit={submit} noValidate>
          {categories.isError ? (
            <ErrorState error={categories.error} onRetry={() => categories.refetch()} />
          ) : (
            <CategorySelect
              id="new-expense-category"
              value={categoryId}
              onChange={setCategoryId}
              categories={categories.data ?? []}
              error={problems.categoryId}
            />
          )}
          {role === "booker" ? (
            <p className="-mt-2 text-sm text-muted-foreground">Som booker registrerer du artistudgifter.</p>
          ) : null}
          <AmountInput label="Beløb" valueOre={amountOre} onChange={setAmountOre} error={problems.amountOre} />
          <DescriptionInput
            id="new-expense-description"
            value={description}
            onChange={setDescription}
            error={problems.description}
          />
          <DjSelect id="new-expense-dj" value={djId} onChange={setDjId} error={problems.djId} />

          <div className="grid gap-2">
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={split}
                onChange={(e) => setSplit(e.target.checked)}
              />
              Fordel på flere aftener
            </label>
            {split ? (
              <fieldset className="grid gap-2">
                <legend className="mb-1 text-sm text-muted-foreground">
                  Beløbet fordeles ligeligt på denne aften og de valgte aftener (højst 7 i alt).
                </legend>
                {nearby.isPending ? <Loading label="Henter aftener…" /> : null}
                {nearby.isError ? <ErrorState error={nearby.error} onRetry={() => nearby.refetch()} /> : null}
                {nearby.data && candidates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Der er ingen andre åbningsdage en måned før eller efter.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {candidates.map((other) => {
                    const checked = otherDates.includes(other.date);
                    // The booker cannot change closed evenings (Å-04).
                    const locked = role === "booker" && other.status === "closed";
                    const full = !checked && otherDates.length >= MAX_OTHER_EVENINGS;
                    return (
                      <label
                        key={other.date}
                        className="flex h-11 items-center gap-2 rounded-lg border border-input px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-muted has-[:disabled]:opacity-50"
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={checked}
                          disabled={locked || full}
                          onChange={(e) => toggleDate(other.date, e.target.checked)}
                        />
                        {dayLabel(other.date)}
                        {other.status === "closed" ? <span className="text-muted-foreground">(afsluttet)</span> : null}
                      </label>
                    );
                  })}
                </div>
                {problems.dates ? <p className="text-sm text-destructive">{problems.dates}</p> : null}
              </fieldset>
            ) : null}
          </div>

          {save.isError && !isLocalValidation(save.error) ? (
            <Alert variant="destructive">
              <AlertTitle>Udgiften blev ikke gemt</AlertTitle>
              <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" size="lg" className="h-11" disabled={save.isPending}>
            {save.isPending ? "Gemmer…" : "Gem udgift"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ---- Correct an expense (e.g. a new fee when a DJ is replaced)

function EditExpenseForm({ expense, role, onDone }: { expense: Expense; role: Role; onDone: () => void }) {
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [categoryId, setCategoryId] = useState<number | null>(expense.category.id);
  const [amountOre, setAmountOre] = useState<number | null>(expense.amountOre);
  const [description, setDescription] = useState(expense.description ?? "");
  const [djId, setDjId] = useState<number | null>(expense.dj?.id ?? null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const prefix = `edit-expense-${expense.id}`;

  const save = useMutation({
    mutationFn: async () => {
      const found: Record<string, string> = {};
      if (categoryId === null) found.categoryId = "Vælg en kategori.";
      if (amountOre === null) found.amountOre = "Skriv et beløb.";
      setProblems(found);
      if (categoryId === null || amountOre === null) throw new Error(LOCAL_VALIDATION);

      // Send only what changed, so the history shows exactly the correction.
      const body: components["schemas"]["ExpenseUpdate"] = {};
      const text = description.trim() === "" ? null : description.trim();
      if (categoryId !== expense.category.id) body.categoryId = categoryId;
      if (amountOre !== expense.amountOre) body.amountOre = amountOre;
      if (text !== expense.description) body.description = text;
      if (djId !== (expense.dj?.id ?? null)) body.djId = djId;
      if (Object.keys(body).length === 0) return null;
      return unwrap(api.PATCH("/expenses/{expenseId}", { params: { path: { expenseId: expense.id } }, body }));
    },
    onSuccess: async (saved) => {
      if (saved) {
        await queryClient.invalidateQueries({ queryKey: expensesKey(expense.date) });
        toast.success("Udgiften er rettet.");
      }
      onDone();
    },
    onError: (error) => {
      if (!isLocalValidation(error)) setProblems((current) => ({ ...current, ...fieldErrors(error) }));
    },
  });

  return (
    <form
      aria-label={`Ret ${expense.category.name}`}
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <CategorySelect
        id={`${prefix}-category`}
        value={categoryId}
        onChange={setCategoryId}
        categories={categories.data ?? []}
        current={expense.category}
        error={problems.categoryId}
      />
      <AmountInput label="Beløb" valueOre={amountOre} onChange={setAmountOre} error={problems.amountOre} />
      <DescriptionInput
        id={`${prefix}-description`}
        value={description}
        onChange={setDescription}
        error={problems.description}
      />
      <DjSelect id={`${prefix}-dj`} value={djId} onChange={setDjId} error={problems.djId} />
      {role === "booker" ? (
        <p className="text-sm text-muted-foreground">Som booker kan du kun vælge artistkategorier.</p>
      ) : null}
      {expense.allocationGroupId ? (
        <p className="text-sm text-muted-foreground">Rettelsen gælder kun denne aftens del af udgiften.</p>
      ) : null}
      {save.isError && !isLocalValidation(save.error) ? (
        <Alert variant="destructive">
          <AlertTitle>Udgiften blev ikke rettet</AlertTitle>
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
