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

/**
 * Puts the sticky header's height in --header-height on <html> while the header is shown.
 * globals.css adds it to scroll-padding-top, so the browser scrolls a focused element below the
 * header instead of under it (WCAG 2.4.11) – also when the header wraps on a narrow screen.
 */
function trackHeaderHeight(header: HTMLElement | null) {
  if (!header) return;
  const root = document.documentElement;
  const observer = new ResizeObserver(() => root.style.setProperty("--header-height", `${header.offsetHeight}px`));
  observer.observe(header);
  return () => {
    observer.disconnect();
    root.style.removeProperty("--header-height");
  };
}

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
      {/* The first Tab stop jumps past the header and the menu (WCAG 2.4.1). It is only shown
          while it has focus. */}
      <a
        href="#indhold"
        className="fixed top-2 left-2 z-50 rounded-lg border border-ring bg-background px-3 py-2 text-sm font-medium ring-3 ring-ring/50 outline-none not-focus:sr-only"
      >
        Spring til indhold
      </a>
      <header ref={trackHeaderHeight} className="sticky top-0 z-10 border-b bg-background">
        {/* On a narrow screen (320 px) the user and the buttons wrap to a line of their own
            instead of making the page scroll sideways, and a long name wraps onto more lines
            instead of being cut off (WCAG 1.4.10). */}
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-2">
          <span className="font-semibold">Natklubben</span>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span className="min-w-0 text-sm wrap-anywhere text-muted-foreground">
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
      {/* The skip link's target: tabIndex -1 lets it take focus. scroll-padding-top on <html>
          keeps the content's top below the sticky header when the browser scrolls to it. */}
      <main id="indhold" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 p-4 outline-none">
        {children}
      </main>
    </div>
  );
}
