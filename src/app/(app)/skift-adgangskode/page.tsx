"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loading } from "@/components/states";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { CURRENT_USER_KEY, useCurrentUser } from "@/lib/api/use-current-user";

const MIN_LENGTH = 12;
const MAX_LENGTH = 128;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Den nuværende adgangskode er forkert.";
    return error.errors[0]?.message ?? error.title;
  }
  return "Kunne ikke kontakte serveren. Prøv igen.";
}

export default function ChangePasswordPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/auth/password", { body: { currentPassword, newPassword } }),
      ),
    onSuccess: async () => {
      // mustChangePassword is now false; reload the user before going on to the start page.
      await queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
      router.replace("/");
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    if (newPassword.length < MIN_LENGTH || newPassword.length > MAX_LENGTH) {
      setLocalError(
        `Den nye adgangskode skal være mellem ${MIN_LENGTH} og ${MAX_LENGTH} tegn.`,
      );
      return;
    }
    if (newPassword !== repeat) {
      setLocalError("De to nye adgangskoder er ikke ens.");
      return;
    }
    change.mutate();
  }

  if (!user) return <Loading />;

  const message =
    localError ?? (change.isError ? errorMessage(change.error) : null);

  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle asChild className="text-xl">
          <h1>Skift adgangskode</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          {user.mustChangePassword ? (
            <Alert>
              <AlertTitle>Du skal vælge en ny adgangskode</AlertTitle>
              <AlertDescription>
                Du kan først bruge systemet, når du har skiftet den adgangskode,
                du fik udleveret.
              </AlertDescription>
            </Alert>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="current-password">Nuværende adgangskode</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              required
              className="h-11 text-base"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="new-password">Ny adgangskode</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              className="h-11 text-base"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              {MIN_LENGTH}–{MAX_LENGTH} tegn.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="repeat-password">Gentag ny adgangskode</Label>
            <Input
              id="repeat-password"
              type="password"
              autoComplete="new-password"
              required
              className="h-11 text-base"
              value={repeat}
              onChange={(event) => setRepeat(event.target.value)}
            />
          </div>
          {message ? (
            <Alert variant="destructive">
              <AlertTitle>Adgangskoden blev ikke skiftet</AlertTitle>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : null}
          <Button
            type="submit"
            size="lg"
            className="h-11"
            disabled={change.isPending}
          >
            {change.isPending ? "Gemmer…" : "Skift adgangskode"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
