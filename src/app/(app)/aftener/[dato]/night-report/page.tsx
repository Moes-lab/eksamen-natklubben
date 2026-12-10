"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { NightReportSection } from "@/components/registration/night-report-section";
import { ErrorState, Forbidden, Loading } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { api, unwrap } from "@/lib/api/client";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { formatDate } from "@/lib/format";

export default function NightReportPage() {
  const { dato } = useParams<{ dato: string }>();
  const { data: user } = useCurrentUser();
  const canRegister = user?.role === "manager" || user?.role === "shift_manager";
  const day = useQuery({
    queryKey: ["opening-day", dato],
    queryFn: () => unwrap(api.GET("/opening-days/{date}", { params: { path: { date: dato } } })),
    enabled: canRegister,
  });

  if (!canRegister) return <Forbidden />;
  if (day.isPending) return <Loading />;
  if (day.isError) return <ErrorState error={day.error} onRetry={() => day.refetch()} />;
  if (day.data.status === "closed" && user.role !== "manager") {
    return <Forbidden message="Aftenen er afsluttet. Kun en manager kan rette den." />;
  }

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Night report {formatDate(dato)}</h1>
        <Link href={`/aftener/${dato}/registrering`} className={buttonVariants({ variant: "outline", size: "lg" })}>
          Tilbage til registrering
        </Link>
      </header>
      <NightReportSection key={dato} date={dato} events={day.data.events} />
    </div>
  );
}
