"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DeleteDay } from "@/components/day/delete-day";
import { NightOverview } from "@/components/day/night-overview";
import { ResultPanel } from "@/components/day/result-panel";
import { SpecialConditionEditor } from "@/components/day/special-condition-editor";
import { Money } from "@/components/money";
import { ErrorState, Loading } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, unwrap, type Role } from "@/lib/api/client";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { SPECIAL_CONDITION_LABELS, capitalize, formatDate, weekdayName } from "@/lib/format";
import { cn } from "@/lib/utils";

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
  // The booker plans the evenings and marks them; the manager may do everything (contracts/README.md).
  const plans = user?.role === "manager" || user?.role === "booker";
  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">
            {capitalize(weekdayName(d.weekday))} {formatDate(d.date)}
          </h1>
          <Badge variant={d.status === "closed" ? "secondary" : "outline"}>
            {d.status === "closed" ? "Afsluttet" : "Planlagt"}
          </Badge>
          {/* The marking is shown wherever the evening is shown (FR-006, US-25). */}
          {d.specialCondition ? (
            <Badge variant="secondary" data-testid="day-special-condition">
              {SPECIAL_CONDITION_LABELS[d.specialCondition]}
            </Badge>
          ) : null}
        </div>
        {d.specialCondition && d.specialConditionNote ? (
          <p className="text-sm text-muted-foreground">{d.specialConditionNote}</p>
        ) : null}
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

      {/* Lineup, organizer, night report, guests and revenue in one place (US-22, FR-024). */}
      <NightOverview day={d} />

      <Card>
        <CardHeader>
          <CardTitle>Aftenens oplysninger</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">Aldersgrænse</dt>
              <dd>{d.ageLimit} år</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Entrépris</dt>
              <dd>
                <Money ore={d.entrancePriceOre} />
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

      {plans ? <SpecialConditionEditor day={d} /> : null}

      {/* The result with the fixed-cost share is for the manager only (contracts/README.md). */}
      {user?.role === "manager" ? <ResultPanel date={d.date} /> : null}

      {/* Only a planned evening can be deleted; the server also refuses one with registrations. */}
      {plans && d.status === "planned" ? <DeleteDay day={d} /> : null}
    </div>
  );
}
