import { TrendingDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Money } from "@/components/money";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { formatCount } from "@/lib/format";

// The dashboard's key figures (US-03, FR-021) as shadcn/ui cards. The values are the
// period totals from GET /reports/period, so they match the charts and the table.

type PeriodTotals = components["schemas"]["PeriodTotals"];

export function KpiCards({ totals }: { totals: PeriodTotals }) {
  const provisional = totals.provisionalDayCount > 0;
  return (
    <div className="grid gap-3">
      {provisional ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">Foreløbig</Badge>
          {totals.provisionalDayCount} af {totals.openingDayCount} åbningsdage mangler tal, så totalerne er
          foreløbige.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi label="Åbningsdage" testId="kpi-opening-days" value={formatCount(totals.openingDayCount)} />
        <Kpi label="Omsætning" testId="kpi-revenue" value={<Kroner ore={totals.revenueTotalOre} />} />
        <Kpi label="Aftenens udgifter" testId="kpi-expenses" value={<Kroner ore={totals.nightExpensesOre} />} />
        <Kpi label="Dækningsbidrag" testId="kpi-contribution" value={<Kroner ore={totals.contributionOre} />} />
        <Kpi
          label="Andel af faste udgifter"
          testId="kpi-share"
          value={<Kroner ore={totals.fixedCostShareOre} />}
        />
        <Kpi
          label="Fuldt resultat"
          testId="kpi-full-result"
          value={<Kroner ore={totals.fullResultOre} />}
          note={totals.fullResultOre === null ? "Mangler faste udgifter for en eller flere måneder" : undefined}
        />
        <Kpi label="Betalende gæster" testId="kpi-paying-guests" value={formatCount(totals.payingGuests)} />
        <Kpi
          label="Barsalg pr. gæst"
          testId="kpi-bar-per-guest"
          value={<Kroner ore={totals.barPerGuestOre} />}
          note={
            <>
              Pr. betalende gæst: <Kroner ore={totals.barPerPayingGuestOre} />
            </>
          }
        />
        <Kpi
          label="Tabsdage"
          testId="kpi-loss-days"
          value={formatCount(totals.lossDayCount)}
          icon={totals.lossDayCount > 0 ? <TrendingDownIcon aria-hidden className="size-5 text-destructive" /> : null}
        />
      </div>
    </div>
  );
}

/** Kroner without tabular figures: a standalone value reads better with proportional digits. */
function Kroner({ ore }: { ore: number | null }) {
  return <Money ore={ore} className="proportional-nums" />;
}

function Kpi({
  label,
  testId,
  value,
  note,
  icon,
}: {
  label: string;
  testId: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        {/* Two cards side by side on a phone: a long word may break rather than be cut off when
            the user sets wider text spacing (WCAG 1.4.12). */}
        <CardDescription className="wrap-anywhere">{label}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-1">
        <div className="flex items-center gap-2">
          {icon}
          <p data-testid={testId} className="text-xl font-semibold sm:text-2xl">
            {value}
          </p>
        </div>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </CardContent>
    </Card>
  );
}
