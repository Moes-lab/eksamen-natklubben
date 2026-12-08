"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { OpeningDayForm } from "@/components/forms/opening-day-form";
import { CashCountSection } from "@/components/registration/cash-count-section";
import { GuestCountsSection } from "@/components/registration/guest-counts-section";
import { NightReportSection } from "@/components/registration/night-report-section";
import { RevenueSection } from "@/components/registration/revenue-section";
import { ErrorState, Forbidden, Loading } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, api, unwrap } from "@/lib/api/client";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { cn } from "@/lib/utils";

/** 2026-12-05 → 05.12.2026 */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

export default function RegistrationPage() {
  const { dato } = useParams<{ dato: string }>();
  const { data: user } = useCurrentUser();
  const day = useQuery({
    queryKey: ["opening-day", dato],
    queryFn: () => unwrap(api.GET("/opening-days/{date}", { params: { path: { date: dato } } })),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });

  if (user?.role === "booker") return <Forbidden />;
  if (day.isPending) return <Loading />;

  if (day.isError) {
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
  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold">Registrering {formatDate(d.date)}</h1>
        <Badge variant={d.status === "closed" ? "secondary" : "outline"}>
          {d.status === "closed" ? "Afsluttet" : "Planlagt"}
        </Badge>
        <Link
          href={`/aftener/${d.date}`}
          className={cn(buttonVariants({ variant: "ghost" }), "h-11 ml-auto")}
        >
          Til aftenens side
        </Link>
      </header>
      <RevenueSection date={d.date} />
      <GuestCountsSection date={d.date} />
      <CashCountSection date={d.date} />
      <NightReportSection date={d.date} events={d.events} />
    </div>
  );
}
