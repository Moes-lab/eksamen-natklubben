"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ResultPanel } from "@/components/day/result-panel";
import { Money } from "@/components/money";
import { MissingValue } from "@/components/missing-value";
import { ErrorState, Loading } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, unwrap, type Role } from "@/lib/api/client";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"];
const EVENT_TYPES = {
  club_night: "Klubaften",
  early_event: "Early event",
  concert: "Koncert",
  other: "Andet",
} as const;

/** 2026-12-05 → 05.12.2026 */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

// Which sub-pages each role may open (contracts/README.md role matrix).
function linksFor(role: Role, dato: string) {
  const base = `/aftener/${dato}`;
  const links: { href: string; label: string }[] = [];
  if (role === "manager" || role === "shift_manager") {
    links.push({ href: `${base}/registrering`, label: "Registrering" });
  }
  if (role === "manager" || role === "booker") {
    links.push({ href: `${base}/udgifter`, label: "Udgifter" });
  }
  if (role === "manager") links.push({ href: `${base}/historik`, label: "Historik" });
  return links;
}

export default function OpeningDayPage() {
  const { dato } = useParams<{ dato: string }>();
  const { data: user } = useCurrentUser();
  const day = useQuery({
    queryKey: ["opening-day", dato],
    queryFn: () => unwrap(api.GET("/opening-days/{date}", { params: { path: { date: dato } } })),
  });

  if (day.isPending) return <Loading />;
  if (day.isError) return <ErrorState error={day.error} onRetry={() => day.refetch()} />;

  const d = day.data;
  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold">
          {WEEKDAYS[d.weekday - 1]} {formatDate(d.date)}
        </h1>
        <Badge variant={d.status === "closed" ? "secondary" : "outline"}>
          {d.status === "closed" ? "Afsluttet" : "Planlagt"}
        </Badge>
      </header>

      {user ? (
        <nav aria-label="Aftenens sider" className="flex flex-wrap gap-2">
          {linksFor(user.role, d.date).map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Events</CardTitle>
        </CardHeader>
        <CardContent>
          {d.events.length === 0 ? (
            <p className="text-muted-foreground">Ingen events er tilføjet.</p>
          ) : (
            <ul className="grid gap-2">
              {d.events.map((event) => (
                <li key={event.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{event.name}</span>
                  <span className="text-sm text-muted-foreground">{EVENT_TYPES[event.type]}</span>
                  {event.organizer ? (
                    <span className="text-sm text-muted-foreground">· {event.organizer.name}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Aftenen</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
            <div>
              <dt className="text-sm text-muted-foreground">Aldersgrænse</dt>
              <dd>{d.ageLimit} år</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Entré</dt>
              <dd>
                <Money ore={d.entrancePriceOre} />
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Betalende gæster</dt>
              <dd>
                <MissingValue value={d.payingGuests} />
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Omsætning</dt>
              <dd>
                <Money ore={d.revenueTotalOre} />
                {d.isProvisional ? <span className="text-sm text-muted-foreground"> (foreløbig)</span> : null}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* The result with the fixed-cost share is for the manager only (contracts/README.md). */}
      {user?.role === "manager" ? <ResultPanel date={d.date} /> : null}
    </div>
  );
}
