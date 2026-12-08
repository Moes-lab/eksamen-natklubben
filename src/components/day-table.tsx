import { TrendingDownIcon } from "lucide-react";
import Link from "next/link";
import { Money } from "@/components/money";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { components } from "@/lib/api/schema";
import { EVENT_TYPE_LABELS, SPECIAL_CONDITION_LABELS, formatDate, weekdayName } from "@/lib/format";

// One row per opening day in the period (US-03, FR-021) and the totals at the bottom. It is
// also the table view of the charts: every value they draw stands here as text.

type PeriodDay = components["schemas"]["PeriodDay"];
type PeriodTotals = components["schemas"]["PeriodTotals"];

export function DayTable({ days, totals }: { days: PeriodDay[]; totals: PeriodTotals }) {
  return (
    <Table aria-label="Åbningsdage i perioden">
      <TableHeader>
        <TableRow>
          <TableHead>Dato</TableHead>
          <TableHead>Ugedag</TableHead>
          <TableHead>Events</TableHead>
          <TableHead className="text-right">Entré</TableHead>
          <TableHead className="text-right">Barsalg</TableHead>
          <TableHead className="text-right">Garderobe</TableHead>
          <TableHead className="text-right">Omsætning</TableHead>
          <TableHead className="text-right">Udgifter</TableHead>
          <TableHead className="text-right">Andel faste udgifter</TableHead>
          <TableHead className="text-right">Dækningsbidrag</TableHead>
          <TableHead className="text-right">Fuldt resultat</TableHead>
          <TableHead className="text-right">Bar pr. betalende gæst</TableHead>
          <TableHead className="text-right">Bar pr. gæst</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {days.map((day) => (
          <TableRow key={day.date}>
            <TableCell>
              <Link href={`/aftener/${day.date}`} className="font-medium underline-offset-4 hover:underline">
                {formatDate(day.date)}
              </Link>
            </TableCell>
            <TableCell>{weekdayName(day.weekday)}</TableCell>
            <TableCell className="min-w-48 whitespace-normal">
              <Events events={day.events} />
            </TableCell>
            <AmountCell ore={day.entranceOre} />
            <AmountCell ore={day.barOre} />
            <AmountCell ore={day.wardrobeOre} />
            <AmountCell ore={day.revenueTotalOre} />
            <AmountCell ore={day.nightExpensesOre} />
            <AmountCell ore={day.fixedCostShareOre} />
            <AmountCell ore={day.contributionOre} />
            <AmountCell ore={day.fullResultOre} />
            <AmountCell ore={day.barPerPayingGuestOre} />
            <TableCell data-testid="bar-per-guest" className="text-right">
              <Money ore={day.barPerGuestOre} />
            </TableCell>
            <TableCell>
              <Status day={day} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={3}>
            I alt ({totals.openingDayCount} {totals.openingDayCount === 1 ? "åbningsdag" : "åbningsdage"})
          </TableCell>
          <AmountCell ore={totals.entranceOre} />
          <AmountCell ore={totals.barOre} />
          <AmountCell ore={totals.wardrobeOre} />
          <AmountCell ore={totals.revenueTotalOre} />
          <AmountCell ore={totals.nightExpensesOre} />
          <AmountCell ore={totals.fixedCostShareOre} />
          <AmountCell ore={totals.contributionOre} />
          <AmountCell ore={totals.fullResultOre} />
          <AmountCell ore={totals.barPerPayingGuestOre} />
          <AmountCell ore={totals.barPerGuestOre} />
          <TableCell>
            {totals.lossDayCount > 0 ? `${totals.lossDayCount} med tab` : null}
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

function AmountCell({ ore }: { ore: number | null }) {
  return (
    <TableCell className="text-right">
      <Money ore={ore} />
    </TableCell>
  );
}

function Events({ events }: { events: PeriodDay["events"] }) {
  if (events.length === 0) return <span className="text-muted-foreground">Ingen events</span>;
  return (
    <ul className="grid gap-0.5">
      {events.map((event) => (
        <li key={event.id}>
          {event.name}{" "}
          <span className="text-xs text-muted-foreground">
            · {EVENT_TYPE_LABELS[event.type]}
            {event.organizer ? ` · ${event.organizer.name}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A loss is marked with an icon and the word "Tab" – not with colour alone (quickstart V6). */
function Status({ day }: { day: PeriodDay }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {day.isLoss ? (
        <span className="inline-flex items-center gap-1 font-medium text-destructive">
          <TrendingDownIcon data-testid="loss-icon" aria-hidden className="size-4" />
          Tab
        </span>
      ) : null}
      {day.isProvisional ? <Badge variant="outline">Foreløbig</Badge> : null}
      {day.specialCondition ? (
        <Badge variant="secondary">{SPECIAL_CONDITION_LABELS[day.specialCondition]}</Badge>
      ) : null}
    </div>
  );
}
