"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { ErrorState, Loading } from "@/components/states";
import { Button } from "@/components/ui/button";
import { api, unwrap, type Role } from "@/lib/api/client";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { driftsdato } from "@/lib/driftsdato";
import { cn } from "@/lib/utils";

const CHANGE_PASSWORD_PATH = "/skift-adgangskode";

type NavItem = { href: string; label: string };

// Pages for the later stories do not exist yet; their links simply 404 until then.
function navFor(role: Role): NavItem[] {
  switch (role) {
    case "manager":
      return [
        { href: "/dashboard", label: "Dashboard" },
        { href: "/aftener", label: "Aftener" },
        { href: "/arrangorer", label: "Arrangører" },
        { href: "/djs", label: "DJs" },
        { href: "/sammenlign", label: "Sammenlign" },
        { href: "/faste-udgifter", label: "Faste udgifter" },
        { href: "/indstillinger", label: "Indstillinger" },
      ];
    case "booker":
      return [
        { href: "/aftener", label: "Aftener" },
        { href: "/arrangorer", label: "Arrangører" },
        { href: "/djs", label: "DJs" },
        { href: "/sammenlign", label: "Sammenlign" },
      ];
    case "shift_manager":
      return [
        {
          href: `/aftener/${driftsdato()}/registrering`,
          label: "Registrering",
        },
        { href: "/aftener", label: "Aftener" },
      ];
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user, error, isPending, refetch } = useCurrentUser();

  const logout = useMutation({
    mutationFn: () => unwrap(api.POST("/auth/logout")),
    onSettled: () => {
      queryClient.clear();
      router.replace("/login");
    },
  });

  const mustChange = user?.mustChangePassword === true;
  const onChangePage = pathname === CHANGE_PASSWORD_PATH;

  // The API answers 403 for everything else while a new password is required.
  useEffect(() => {
    if (mustChange && !onChangePage) router.replace(CHANGE_PASSWORD_PATH);
  }, [mustChange, onChangePage, router]);

  if (isPending) return <Loading />;
  if (error || !user) {
    return (
      <div className="p-4">
        <ErrorState error={error} onRetry={() => refetch()} />
      </div>
    );
  }

  if (mustChange && !onChangePage) return <Loading />;

  const nav = mustChange ? [] : navFor(user.role);
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-2">
          <span className="font-semibold">Natklubben</span>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {user.displayName ?? user.username}
            </span>
            {mustChange ? null : (
              <Button asChild variant="ghost" size="sm">
                <Link href={CHANGE_PASSWORD_PATH}>Skift kode</Link>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
            >
              Log ud
            </Button>
          </div>
        </div>
        {nav.length > 0 ? (
          <nav
            aria-label="Hovedmenu"
            className="mx-auto w-full max-w-5xl overflow-x-auto px-2"
          >
            <ul className="flex gap-1 pb-2">
              {nav.map((item) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted",
                        active && "bg-muted text-foreground",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4">{children}</main>
    </div>
  );
}
