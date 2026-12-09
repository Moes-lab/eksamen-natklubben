"use client";

import { InfoIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MissingValue } from "@/components/missing-value";
import { Money } from "@/components/money";
import { EmptyList } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { components } from "@/lib/api/schema";
import { EVENT_TYPE_LABELS, SPECIAL_CONDITION_LABELS, formatCount, formatDate, formatOneDecimal } from "@/lib/format";

// Key figures for an organizer or a DJ (US-23, FR-025): the number of evenings, the average
// number of paying guests and the average revenue from entrance and bar, with the evenings
// below – each links to the evening with its night report. Figures that rest on one evening,
// or an average that rests on fewer evenings than the count, say so.

type EntityStats = components["schemas"]["EntityStats"];
type StatsNight = components["schemas"]["StatsNight"];

/**
 * "Bygger på 2 af 3 aftener" when an average leaves out evenings without the figure. Without
 * any such evening the average is shown as missing, which says it already.
 */
function basisNote(withFigure: number, nightCount: number): string | undefined {
  if (withFigure === 0 || withFigure === nightCount) return undefined;
  return `Bygger på ${withFigure} af ${nightCount} aftener`;
}

function StatTile({
  label,
  testId,
  value,
  note,
}: {
  label: string;
  testId: string;
  value: ReactNode;
  note?: string;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-1">
        <p data-testid={testId} className="text-xl font-semibold sm:text-2xl">
          {value}
        </p>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </CardContent>
    </Card>
  );
}

export function EntityStatsView({ stats }: { stats: EntityStats }) {
  const withGuests = stats.nights.filter((n) => n.payingGuests !== null).length;
  const withRevenue = stats.nights.filter((n) => n.entranceOre !== null && n.barOre !== null).length;

  return (
    <div className="grid gap-4">
      {stats.basedOnSingleNight ? (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>Nøgletallene bygger på én aften.</AlertTitle>
          <AlertDescription>Ét enkelt grundlag – brug tallene med forsigtighed.</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Aftener" testId="stats-night-count" value={formatCount(stats.nightCount)} />
        <StatTile
          label="Gns. betalende gæster"
          testId="stats-avg-paying"
          value={
            <MissingValue value={stats.avgPayingGuests}>
              {stats.avgPayingGuests === null ? null : formatOneDecimal(stats.avgPayingGuests)}
            </MissingValue>
          }
          note={basisNote(withGuests, stats.nightCount)}
        />
        <StatTile
          label="Gns. omsætning fra entré og bar"
          testId="stats-avg-revenue"
          value={<Money ore={stats.avgDoorAndBarRevenueOre} />}
          note={basisNote(withRevenue, stats.nightCount)}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Nøgletallene bygger på aftener til og med i dag. Et gennemsnit bruger kun de aftener, hvor tallet er
        registreret.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>Aftenerne</CardTitle>
          <CardDescription>Nyeste først. Åbn en aften for at se tallene og night reporten.</CardDescription>
        </CardHeader>
        <CardContent>
          {stats.nights.length === 0 ? (
            <EmptyList>Ingen aftener fundet.</EmptyList>
          ) : (
            <NightsTable nights={stats.nights} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function NightsTable({ nights }: { nights: StatsNight[] }) {
  return (
    <Table aria-label="Aftener med nøgletal">
      <TableHeader>
        <TableRow>
          <TableHead>Dato</TableHead>
          <TableHead>Events</TableHead>
          <TableHead className="text-right">Betalende gæster</TableHead>
          <TableHead className="text-right">Entré</TableHead>
          <TableHead className="text-right">Barsalg</TableHead>
          <TableHead>Night report</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {nights.map((night) => (
          <TableRow key={night.date}>
            <TableCell>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/aftener/${night.date}`} className="font-medium underline-offset-4 hover:underline">
                  {formatDate(night.date)}
                </Link>
                {night.specialCondition ? (
                  <Badge variant="secondary">{SPECIAL_CONDITION_LABELS[night.specialCondition]}</Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="min-w-48 whitespace-normal">
              <ul className="grid gap-0.5">
                {night.events.map((e) => (
                  <li key={e.id}>
                    {e.name}{" "}
                    <span className="text-xs text-muted-foreground">
                      · {EVENT_TYPE_LABELS[e.type]}
                      {e.organizer ? ` · ${e.organizer.name}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              <MissingValue value={night.payingGuests}>
                {night.payingGuests === null ? null : formatCount(night.payingGuests)}
              </MissingValue>
            </TableCell>
            <TableCell className="text-right">
              <Money ore={night.entranceOre} />
            </TableCell>
            <TableCell className="text-right">
              <Money ore={night.barOre} />
            </TableCell>
            <TableCell>
              {night.nightReportExists ? (
                <Link
                  href={`/aftener/${night.date}`}
                  aria-label={`Åbn night report for ${formatDate(night.date)}`}
                  className="underline underline-offset-4"
                >
                  Åbn
                </Link>
              ) : (
                <span className="text-muted-foreground italic">mangler</span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
