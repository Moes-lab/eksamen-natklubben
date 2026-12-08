"use client";

import { useQuery } from "@tanstack/react-query";
import { ErrorState, Loading } from "@/components/states";
import { api, unwrap } from "@/lib/api/client";

// Placeholder until US4. It calls a manager-only endpoint so that other roles see "Ingen adgang".
export default function DashboardPage() {
  const { error, isPending, refetch } = useQuery({
    queryKey: ["users"],
    queryFn: () => unwrap(api.GET("/users")),
    retry: false,
  });

  if (isPending) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;
  return (
    <section>
      <h1 className="text-xl font-semibold">Dashboard</h1>
      <p className="mt-2 text-muted-foreground">
        Dashboardet er endnu ikke bygget.
      </p>
    </section>
  );
}
