"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { EmptyList, ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, ApiError, unwrap, type Role } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

type User = components["schemas"]["User"];

const USERS_KEY = ["users"] as const;
const ROLES: { value: Role; label: string }[] = [
  { value: "manager", label: "Manager" },
  { value: "shift_manager", label: "Shift manager" },
  { value: "booker", label: "Booker" },
];

const roleLabel = (role: Role) =>
  ROLES.find((r) => r.value === role)?.label ?? role;

/** dd.mm.yyyy in Danish local time. */
function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("da-DK", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Copenhagen",
  }).format(new Date(iso));
}

function errorText(error: unknown): string {
  if (error instanceof ApiError)
    return error.errors[0]?.message ?? error.detail ?? error.title;
  return "Kunne ikke kontakte serveren. Prøv igen.";
}

export default function UsersPage() {
  const {
    data: users,
    error,
    isPending,
    refetch,
  } = useQuery({
    queryKey: USERS_KEY,
    queryFn: () => unwrap(api.GET("/users")),
    retry: false,
  });
  const [confirming, setConfirming] = useState<User | null>(null);

  if (isPending) return <Loading />;
  // 403 for non-managers shows "Ingen adgang".
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;

  return (
    <section className="grid gap-4">
      <h1 className="text-xl font-semibold">Brugere</h1>
      <CreateUserForm />
      {users.length === 0 ? (
        <EmptyList>Ingen brugere.</EmptyList>
      ) : (
        <ul className="grid gap-3">
          {users.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              onToggleActive={() => setConfirming(user)}
            />
          ))}
        </ul>
      )}
      <ConfirmActiveDialog
        user={confirming}
        onClose={() => setConfirming(null)}
      />
    </section>
  );
}

function CreateUserForm() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("shift_manager");
  const [initialPassword, setInitialPassword] = useState("");

  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/users", {
          body: {
            username,
            displayName: displayName.trim() || null,
            role,
            initialPassword,
          },
        }),
      ),
    onSuccess: async (user) => {
      await queryClient.invalidateQueries({ queryKey: USERS_KEY });
      toast.success(`Brugeren ${user.username} er oprettet.`);
      setUsername("");
      setDisplayName("");
      setInitialPassword("");
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    create.mutate();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Opret bruger</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="new-username">Brugernavn</Label>
            <Input
              id="new-username"
              autoComplete="off"
              autoCapitalize="none"
              required
              className="h-11 text-base"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="new-display-name">Visningsnavn</Label>
            <Input
              id="new-display-name"
              autoComplete="off"
              className="h-11 text-base"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="new-role">Rolle</Label>
            <Select
              value={role}
              onValueChange={(value) => setRole(value as Role)}
            >
              <SelectTrigger id="new-role" className="h-11 w-full text-base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="new-initial-password">Startkode</Label>
            <Input
              id="new-initial-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              className="h-11 text-base"
              value={initialPassword}
              onChange={(event) => setInitialPassword(event.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              12–128 tegn. Brugeren skal vælge en ny kode ved første login.
            </p>
          </div>
          {create.isError ? (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertTitle>Brugeren blev ikke oprettet</AlertTitle>
              <AlertDescription>{errorText(create.error)}</AlertDescription>
            </Alert>
          ) : null}
          <Button
            type="submit"
            size="lg"
            className="h-11 sm:col-span-2"
            disabled={create.isPending}
          >
            {create.isPending ? "Opretter…" : "Opret bruger"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function UserRow({
  user,
  onToggleActive,
}: {
  user: User;
  onToggleActive: () => void;
}) {
  const queryClient = useQueryClient();
  const changeRole = useMutation({
    mutationFn: (role: Role) =>
      unwrap(
        api.PATCH("/users/{userId}", {
          params: { path: { userId: user.id } },
          body: { role },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: USERS_KEY }),
    onError: (error) => toast.error(errorText(error)),
  });

  return (
    <li>
      {/* A deactivated user is marked by the badge and a muted background – not by fading
          the card, which would take the text below 4.5:1 (docs/tilgaengelighed.md). */}
      <Card className={user.isActive ? undefined : "bg-muted/50"}>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">
              {user.displayName ?? user.username}
            </span>
            {user.displayName ? (
              <span className="text-sm text-muted-foreground">
                {user.username}
              </span>
            ) : null}
            {user.isActive ? null : (
              <Badge variant="secondary">Deaktiveret</Badge>
            )}
            {user.mustChangePassword ? (
              <Badge variant="outline">Skal skifte kode</Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Oprettet {formatDate(user.createdAt)} · Seneste login{" "}
            {user.lastLoginAt ? formatDate(user.lastLoginAt) : "aldrig"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={user.role}
              onValueChange={(value) => changeRole.mutate(value as Role)}
              disabled={changeRole.isPending}
            >
              <SelectTrigger
                aria-label={`Rolle for ${user.username}`}
                className="h-11 w-48 text-base"
              >
                <SelectValue>{roleLabel(user.role)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant={user.isActive ? "destructive" : "outline"}
              className="h-11"
              onClick={onToggleActive}
            >
              {user.isActive ? "Deaktiver" : "Genaktiver"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </li>
  );
}

function ConfirmActiveDialog({
  user,
  onClose,
}: {
  user: User | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: (target: User) =>
      unwrap(
        api.PATCH("/users/{userId}", {
          params: { path: { userId: target.id } },
          body: { isActive: !target.isActive },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: USERS_KEY });
      onClose();
    },
  });

  const deactivating = user?.isActive ?? true;
  return (
    <Dialog
      open={user !== null}
      onOpenChange={(open) => {
        if (!open) {
          toggle.reset();
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {deactivating ? "Deaktiver bruger?" : "Genaktiver bruger?"}
          </DialogTitle>
          <DialogDescription>
            {deactivating
              ? `${user?.username} bliver logget ud og kan ikke logge ind igen, før brugeren genaktiveres. Registreringerne bevares.`
              : `${user?.username} kan logge ind igen.`}
          </DialogDescription>
        </DialogHeader>
        {toggle.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Ændringen blev ikke gemt</AlertTitle>
            <AlertDescription>{errorText(toggle.error)}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuller
          </Button>
          <Button
            variant={deactivating ? "destructive" : "default"}
            disabled={toggle.isPending || !user}
            onClick={() => user && toggle.mutate(user)}
          >
            {deactivating ? "Deaktiver" : "Genaktiver"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
