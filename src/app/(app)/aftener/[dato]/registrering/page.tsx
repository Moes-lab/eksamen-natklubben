"use client";

import { useQuery } from "@tanstack/react-query";
import { LockIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useId } from "react";
import { OpeningDayForm } from "@/components/forms/opening-day-form";
import { CashCountSection } from "@/components/registration/cash-count-section";
import { CompletenessPanel } from "@/components/registration/completeness-panel";
import { GuestCountsSection } from "@/components/registration/guest-counts-section";
import { RevenueSection } from "@/components/registration/revenue-section";
import { ErrorState, Forbidden, Loading } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, api, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { formatDate, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

type OpeningDay = components["schemas"]["OpeningDay"];

/** Who closed the evening and when; after closing only the manager may correct it (Å-04). */
function ClosedNotice({ day, isManager }: { day: OpeningDay; isManager: boolean }) {
  const headingId = useId();
  const by = day.closedBy ? (day.closedBy.displayName ?? day.closedBy.username) : null;
  const when = day.closedAt ? ` den ${formatTimestamp(day.closedAt)}` : "";
  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardHeader>
        <CardTitle id={headingId} className="flex items-center gap-2">
          <LockIcon aria-hidden className="size-4 shrink-0" />
          Aftenen er afsluttet
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p>{by ? `Afsluttet af ${by}${when}.` : `Afsluttet${when}.`}</p>
        {isManager ? (
          <>
            <p className="text-muted-foreground">
              Som manager kan du stadig rette tallene. Hver rettelse står i historikken med navn og tidspunkt.
            </p>
            <Link
              href={`/aftener/${day.date}/historik`}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 sm:justify-self-start")}
            >
              Se historik
            </Link>
          </>
        ) : (
          <p>Kun en manager kan rette tallene nu.</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function RegistrationPage() {
  const { dato } = useParams<{ dato: string }>();
  const { data: user } = useCurrentUser();
  const day = useQuery({
    queryKey: ["opening-day", dato],
    queryFn: () => unwrap(api.GET("/opening-days/{date}", { params: { path: { date: dato } } })),
  });

  if (user?.role === "booker") return <Forbidden />;
  if (day.isPending) return <Loading />;

  // A refetch that fails keeps the evening on screen, unless access is gone: a shift manager
  // reading a closed evening gets 403 with the reason, which is shown instead.
  const lostAccess = day.error instanceof ApiError && day.error.status === 403;
  if (!day.data || lostAccess) {
    if (day.error instanceof ApiError && day.error.status === 404) {
      return (
        <div className="grid gap-4">
          <h1 className="text-2xl font-semibold">Registrering {formatDate(dato)}</h1>
          <Card>
            <CardHeader>
              <CardTitle>Aftenen findes ikke endnu</CardTitle>
            </CardHeader>
            <CardContent>
              <OpeningDayForm initialDate={dato} lockDate onCreated={() => day.refetch()} />
            </CardContent>
          </Card>
        </div>
      );
    }
    return <ErrorState error={day.error} onRetry={() => day.refetch()} />;
  }

  const d = day.data;
  const closed = d.status === "closed";
  const isManager = user?.role === "manager";
  // Closed evenings are read-only for everyone but the manager (Å-04).
  const editable = !closed || isManager;

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold">Registrering {formatDate(d.date)}</h1>
        <Badge variant={closed ? "secondary" : "outline"}>{closed ? "Afsluttet" : "Planlagt"}</Badge>
        {/* A shift manager cannot open a closed evening at all, so no link to a refusal. */}
        {editable ? (
          <Link href={`/aftener/${d.date}`} className={cn(buttonVariants({ variant: "ghost" }), "h-11 ml-auto")}>
            Til aftenens side
          </Link>
        ) : null}
      </header>
      {closed ? <ClosedNotice day={d} isManager={isManager} /> : null}
      {editable ? (
        <>
          <Link
            href={`/aftener/${d.date}/night-report`}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 sm:justify-self-start")}
          >
            Åbn night report
          </Link>
          <RevenueSection date={d.date} />
          <GuestCountsSection date={d.date} />
          <CashCountSection date={d.date} />
        </>
      ) : null}
      {closed ? null : <CompletenessPanel date={d.date} />}
    </div>
  );
}
