"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { CURRENT_USER_KEY } from "@/lib/api/use-current-user";

const GENERIC_ERROR = "Brugernavn eller adgangskode er forkert.";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      const minutes = error.retryAfter ? Math.ceil(error.retryAfter / 60) : null;
      return minutes
        ? `For mange forkerte forsøg. Prøv igen om ${minutes} ${minutes === 1 ? "minut" : "minutter"}.`
        : "For mange forkerte forsøg. Prøv igen om lidt.";
    }
    // Same text for unknown user and wrong password (FR-001).
    if (error.status === 401) return GENERIC_ERROR;
    return error.title;
  }
  return "Kunne ikke kontakte serveren. Prøv igen.";
}

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const login = useMutation({
    mutationFn: () => unwrap(api.POST("/auth/login", { body: { username, password } })),
    onSuccess: (user) => {
      queryClient.setQueryData(CURRENT_USER_KEY, user);
      router.replace(user.mustChangePassword ? "/skift-adgangskode" : "/");
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    login.mutate();
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle asChild className="text-xl">
            <h1>Log ind</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="username">Brugernavn</Label>
              <Input
                id="username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                required
                className="h-11 text-base"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Adgangskode</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="h-11 text-base"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {login.isError ? (
              <Alert variant="destructive">
                <AlertTitle>Login mislykkedes</AlertTitle>
                <AlertDescription>{errorMessage(login.error)}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" size="lg" className="h-11" disabled={login.isPending}>
              {login.isPending ? "Logger ind…" : "Log ind"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
