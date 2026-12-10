"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { EyeIcon, EyeOffIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useState, type SubmitEvent } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/forms/native-select";
import { ErrorState, Forbidden, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { api, ApiError, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { EXPENSE_GROUP_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";

// The manager's expense categories (US-08, FR-014, quickstart V11 steps 1–2). A new category
// can be used at once. A category that is used, or one of the standard categories, can only be
// renamed or hidden, so old figures never change; a hidden category cannot be chosen for new
// expenses. The server decides; this page only offers what it will accept.

type ExpenseCategory = components["schemas"]["ExpenseCategory"];
type ExpenseGroup = components["schemas"]["ExpenseGroup"];

const GROUPS = Object.keys(EXPENSE_GROUP_LABELS) as ExpenseGroup[];
/** data-model.md, expense_categories.name */
const NAME_MAX_LENGTH = 60;
const NAME_REQUIRED = "Navnet skal udfyldes.";
/** Marks a client-side check that stopped the save; the fields already show why. */
const LOCAL_VALIDATION = "local-validation";

/** Every list of categories (also the expense forms') starts with this key. */
const CATEGORIES_KEY = ["expense-categories"] as const;
const ALL_CATEGORIES_KEY = [...CATEGORIES_KEY, { includeHidden: true }] as const;

function isLocalValidation(error: unknown): boolean {
  return error instanceof Error && error.message === LOCAL_VALIDATION;
}

/** The name as the server saves it: runs of whitespace become one space, no space at the ends. */
function normalizeName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

/** Field errors from a 422, and a taken name (409) shown at the name field. */
function problemsFrom(error: unknown): Record<string, string> {
  const problems = fieldErrors(error);
  if (error instanceof ApiError && error.status === 409) problems.name = error.title;
  return problems;
}

/** A new name shows in the expenses, the fixed costs and the results, so those are read again. */
async function refreshAfterRename(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY }),
    queryClient.invalidateQueries({ queryKey: ["expenses"] }),
    queryClient.invalidateQueries({ queryKey: ["fixed-costs"] }),
    queryClient.invalidateQueries({ queryKey: ["result"] }),
  ]);
}

/** What the manager can still do with the category, and why not more. */
function statusText(category: ExpenseCategory): string {
  const parts: string[] = [];
  if (category.isHidden) parts.push("Kan ikke vælges til nye udgifter");
  if (category.isSystem) parts.push("Standardkategori – kan kun skjules, ikke slettes");
  else if (category.inUse) parts.push("Brugt – kan kun skjules, ikke slettes");
  else parts.push("Ikke brugt – kan slettes");
  return parts.join(" · ");
}

export default function CategoriesPage() {
  const { data: user } = useCurrentUser();
  if (!user) return <Loading />;
  // Adding, renaming, hiding and deleting categories is for the manager only (contracts/README.md).
  if (user.role !== "manager") return <Forbidden />;
  return <Categories />;
}

function Categories() {
  const categories = useQuery({
    queryKey: ALL_CATEGORIES_KEY,
    queryFn: () => unwrap(api.GET("/expense-categories", { params: { query: { includeHidden: true } } })),
  });

  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">Udgiftskategorier</h1>
        <p className="text-muted-foreground">
          En ny kategori kan bruges med det samme. En brugt kategori eller en standardkategori kan kun skjules,
          så gamle tal ikke ændres.
        </p>
      </header>

      <NewCategoryForm />

      <Card>
        <CardHeader>
          <CardTitle>Kategorier</CardTitle>
          <CardDescription>En skjult kategori står stadig på de aftener, hvor den er brugt.</CardDescription>
        </CardHeader>
        <CardContent>
          {categories.isPending ? (
            <Loading />
          ) : categories.isError ? (
            <ErrorState error={categories.error} onRetry={() => categories.refetch()} />
          ) : (
            <CategoryList categories={categories.data} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ---- New category

function NewCategoryForm() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [group, setGroup] = useState<ExpenseGroup | "">("");
  const [problems, setProblems] = useState<Record<string, string>>({});

  const create = useMutation({
    mutationFn: async () => {
      const found: Record<string, string> = {};
      if (normalizeName(name) === "") found.name = NAME_REQUIRED;
      if (group === "") found.group = "Vælg en gruppe.";
      setProblems(found);
      if (group === "" || found.name) throw new Error(LOCAL_VALIDATION);
      return unwrap(api.POST("/expense-categories", { body: { name: normalizeName(name), group } }));
    },
    onSuccess: async (category) => {
      await queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
      toast.success(`Kategorien ${category.name} er oprettet og kan bruges med det samme.`);
      setName("");
      setGroup("");
    },
    onError: (error) => {
      if (!isLocalValidation(error)) setProblems(problemsFrom(error));
    },
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    create.mutate();
  }

  // A failure without a field to point at, e.g. no connection.
  const failed =
    create.isError && !isLocalValidation(create.error) && Object.keys(problemsFrom(create.error)).length === 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Opret kategori</CardTitle>
      </CardHeader>
      <CardContent>
        <form aria-label="Opret kategori" className="grid gap-4 sm:grid-cols-2" onSubmit={submit} noValidate>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="new-category-name">Navn</Label>
            <Input
              id="new-category-name"
              autoComplete="off"
              className="h-11 text-base"
              maxLength={NAME_MAX_LENGTH}
              value={name}
              aria-invalid={problems.name ? true : undefined}
              aria-describedby={problems.name ? "new-category-name-error" : undefined}
              onChange={(e) => setName(e.target.value)}
            />
            {problems.name ? (
              <p id="new-category-name-error" className="text-sm text-destructive">
                {problems.name}
              </p>
            ) : null}
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="new-category-group">Gruppe</Label>
            <NativeSelect
              id="new-category-group"
              value={group}
              aria-invalid={problems.group ? true : undefined}
              aria-describedby="new-category-group-hint"
              onChange={(e) => setGroup(e.target.value as ExpenseGroup | "")}
            >
              <option value="">Vælg gruppe</option>
              {GROUPS.map((g) => (
                <option key={g} value={g}>
                  {EXPENSE_GROUP_LABELS[g]}
                </option>
              ))}
            </NativeSelect>
            {problems.group ? <p className="text-sm text-destructive">{problems.group}</p> : null}
            <p id="new-category-group-hint" className="text-sm text-muted-foreground">
              Faste udgifter registreres pr. måned; de andre grupper på den enkelte aften. Udgifter i gruppen Bar
              trækkes fra barsalget i barens resultat.
            </p>
          </div>
          {failed ? (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertTitle>Kategorien blev ikke oprettet</AlertTitle>
              <AlertDescription>{saveErrorMessage(create.error)}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" size="lg" className="h-11 sm:col-span-2" disabled={create.isPending}>
            {create.isPending ? "Opretter…" : "Opret kategori"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ---- The list, grouped as in the expense form

function CategoryList({ categories }: { categories: ExpenseCategory[] }) {
  return (
    <div className="grid gap-6">
      {GROUPS.map((group) => {
        // In the server's order within the group: by name.
        const items = categories.filter((c) => c.group === group);
        if (items.length === 0) return null;
        const headingId = `category-group-${group}`;
        return (
          <section key={group} aria-labelledby={headingId} className="grid gap-2">
            <h3 id={headingId} className="font-semibold">
              {EXPENSE_GROUP_LABELS[group]}
            </h3>
            <ul className="grid gap-2">
              {items.map((category) => (
                <CategoryRow key={category.id} category={category} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function CategoryRow({ category }: { category: ExpenseCategory }) {
  const [renaming, setRenaming] = useState(false);

  if (renaming) {
    return (
      <li className="rounded-lg border border-border p-3">
        <RenameCategoryForm category={category} onDone={() => setRenaming(false)} />
      </li>
    );
  }

  return (
    <li
      aria-label={category.name}
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border p-3",
        category.isHidden && "bg-muted/50",
      )}
    >
      <div className="grid min-w-0 flex-1 basis-48 gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium break-words">{category.name}</span>
          {category.isHidden ? <Badge variant="secondary">Skjult</Badge> : null}
        </span>
        <span className="text-xs text-muted-foreground">{statusText(category)}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          className="h-11"
          aria-label={`Omdøb ${category.name}`}
          onClick={() => setRenaming(true)}
        >
          <PencilIcon aria-hidden /> Omdøb
        </Button>
        <HideCategoryButton category={category} />
        {/* A used or standard category can only be hidden (FR-014); the server says the same (409). */}
        {!category.isSystem && !category.inUse ? <DeleteCategoryButton category={category} /> : null}
      </div>
    </li>
  );
}

function HideCategoryButton({ category }: { category: ExpenseCategory }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH("/expense-categories/{categoryId}", {
          params: { path: { categoryId: category.id } },
          body: { isHidden: !category.isHidden },
        }),
      ),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
      toast.success(
        saved.isHidden
          ? `${saved.name} er skjult og kan ikke vælges til nye udgifter.`
          : `${saved.name} kan vælges til nye udgifter igen.`,
      );
    },
    onError: (error) => toast.error(saveErrorMessage(error)),
  });

  const action = category.isHidden ? "Vis" : "Skjul";
  return (
    <Button
      variant="outline"
      className="h-11"
      aria-label={`${action} ${category.name}`}
      disabled={toggle.isPending}
      onClick={() => toggle.mutate()}
    >
      {category.isHidden ? <EyeIcon aria-hidden /> : <EyeOffIcon aria-hidden />} {action}
    </Button>
  );
}

function DeleteCategoryButton({ category }: { category: ExpenseCategory }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/expense-categories/{categoryId}", { params: { path: { categoryId: category.id } } })),
    onSuccess: async () => {
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
      toast.success(`Kategorien ${category.name} er slettet.`);
    },
    // Used meanwhile (409): the list is read again, so the row no longer offers deletion.
    onError: () => queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY }),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) remove.reset();
      }}
    >
      <Button
        variant="outline"
        className="h-11"
        aria-label={`Slet ${category.name}`}
        onClick={() => setOpen(true)}
      >
        <Trash2Icon aria-hidden /> Slet
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Slet kategorien?</DialogTitle>
          <DialogDescription>
            {category.name} er ikke brugt på nogen aften og forsvinder fra listen. Sletningen står i historikken.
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
            {remove.isPending ? "Sletter…" : "Slet kategori"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---- Rename

function RenameCategoryForm({ category, onDone }: { category: ExpenseCategory; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(category.name);
  const [problem, setProblem] = useState<string>();
  const inputId = `rename-category-${category.id}`;

  const save = useMutation({
    mutationFn: async () => {
      const normalized = normalizeName(name);
      if (normalized === "") {
        setProblem(NAME_REQUIRED);
        throw new Error(LOCAL_VALIDATION);
      }
      setProblem(undefined);
      // The same name writes nothing, so the history only shows real changes.
      if (normalized === category.name) return null;
      return unwrap(
        api.PATCH("/expense-categories/{categoryId}", {
          params: { path: { categoryId: category.id } },
          body: { name: normalized },
        }),
      );
    },
    onSuccess: async (saved) => {
      if (saved) {
        await refreshAfterRename(queryClient);
        toast.success(`Kategorien hedder nu ${saved.name}.`);
      }
      onDone();
    },
    onError: (error) => {
      if (!isLocalValidation(error)) setProblem(problemsFrom(error).name);
    },
  });

  const failed = save.isError && !isLocalValidation(save.error) && !problemsFrom(save.error).name;

  return (
    <form
      aria-label={`Omdøb ${category.name}`}
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={inputId}>Nyt navn til {category.name}</Label>
        <Input
          id={inputId}
          autoComplete="off"
          autoFocus
          className="h-11 text-base"
          maxLength={NAME_MAX_LENGTH}
          value={name}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${inputId}-error` : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {problem ? (
          <p id={`${inputId}-error`} className="text-sm text-destructive">
            {problem}
          </p>
        ) : null}
      </div>
      {failed ? (
        <Alert variant="destructive">
          <AlertTitle>Kategorien blev ikke omdøbt</AlertTitle>
          <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={save.isPending}>
          {save.isPending ? "Gemmer…" : "Gem navn"}
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={onDone}>
          Annullér
        </Button>
      </div>
    </form>
  );
}
