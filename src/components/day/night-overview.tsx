"use client";

import { useQuery } from "@tanstack/react-query";
import { FileWarningIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { MissingValue } from "@/components/missing-value";
import { Money } from "@/components/money";
import { ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { BUSINESS_TIME_ZONE, driftsdato } from "@/lib/driftsdato";
import { EVENT_TYPE_LABELS, formatCount } from "@/lib/format";

// An evening's figures and night report in one place (US-22, FR-024): lineup, organizer,
// guest counts, the revenue from entrance and bar, and the whole night report. If the night
// report is not filled in, that is said plainly.

type OpeningDay = components["schemas"]["OpeningDay"];
type Revenue = components["schemas"]["Revenue"];
type NightReport = components["schemas"]["NightReport"];

const savedAtFormat = new Intl.DateTimeFormat("da-DK", {
  timeZone: BUSINESS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** The amount that counts for a source: registered amount, 0 when closed, otherwise missing. */
function amountOf(items: Revenue[], source: Revenue["source"]): number | null {
  const row = items.find((r) => r.source === source);
  if (!row) return null;
  if (row.status === "closed") return 0;
  return row.status === "registered" ? row.amountOre : null;
}

function Figure({ label, testId, children }: { label: string; testId: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd data-testid={testId} className="font-medium tabular-nums">
        {children}
      </dd>
    </div>
  );
}

function Count({ value }: { value: number | null }) {
  return <MissingValue value={value}>{value === null ? null : formatCount(value)}</MissingValue>;
}

function ReportField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ReportText({ label, text, empty }: { label: string; text: string | null; empty: string }) {
  return (
    <ReportField label={label}>
      {text?.trim() ? (
        <span className="whitespace-pre-line">{text}</span>
      ) : (
        <span className="text-muted-foreground italic">{empty}</span>
      )}
    </ReportField>
  );
}

export function NightOverview({ day }: { day: OpeningDay }) {
  const titleId = useId();
  const report = useQuery({
    queryKey: ["night-report", day.date],
    queryFn: () => unwrap(api.GET("/opening-days/{date}/night-report", { params: { path: { date: day.date } } })),
  });
  const revenues = useQuery({
    queryKey: ["revenues", day.date],
    queryFn: () => unwrap(api.GET("/opening-days/{date}/revenues", { params: { path: { date: day.date } } })),
  });

  const items = revenues.data?.items ?? [];
  const mainBar = amountOf(items, "main_bar");
  const backyard = amountOf(items, "backyard");
  const bar = mainBar === null || backyard === null ? null : mainBar + backyard;

  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId}>Aftenen samlet</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-5">
        <section aria-label="Lineup og arrangør" className="grid gap-2">
          {day.events.length === 0 ? (
            <p className="text-muted-foreground">Ingen events er tilføjet.</p>
          ) : (
            <ul className="grid gap-3">
              {day.events.map((event) => (
                <li key={event.id} className="grid gap-0.5">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium">{event.name}</span>
                    <span className="text-sm text-muted-foreground">{EVENT_TYPE_LABELS[event.type]}</span>
                  </p>
                  <p className="text-sm">
                    <span className="text-muted-foreground">Arrangør: </span>
                    {event.organizer ? event.organizer.name : <MissingValue value={null} />}
                  </p>
                  <p className="text-sm">
                    <span className="text-muted-foreground">Lineup: </span>
                    {event.djs.length ? event.djs.map((dj) => dj.name).join(", ") : <MissingValue value={null} />}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Gæster og indtægter" className="grid gap-2">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            <Figure label="Betalende gæster" testId="overview-paying-guests">
              <Count value={day.payingGuests} />
            </Figure>
            <Figure label="Gæster i alt" testId="overview-total-guests">
              <Count value={day.totalGuests} />
            </Figure>
            <Figure label="Entré" testId="overview-entrance">
              {revenues.isPending ? "…" : <Money ore={amountOf(items, "entrance")} />}
            </Figure>
            <Figure label="Barsalg (inde og ude)" testId="overview-bar">
              {revenues.isPending ? "…" : <Money ore={bar} />}
            </Figure>
          </dl>
          {revenues.isError ? <ErrorState error={revenues.error} onRetry={() => revenues.refetch()} /> : null}
        </section>

        <section aria-label="Night report" className="grid gap-3">
          {report.isPending ? <Loading /> : null}
          {report.isError ? <ErrorState error={report.error} onRetry={() => report.refetch()} /> : null}
          {report.data ? <ReportBody date={day.date} report={report.data} /> : null}
        </section>
      </CardContent>
    </Card>
  );
}

function ReportBody({ date, report }: { date: string; report: NightReport }) {
  if (!report.exists) {
    // A planned evening has not taken place yet, so its night report is not missing.
    if (date > driftsdato()) {
      return <p className="text-muted-foreground">Night reporten udfyldes på aftenen.</p>;
    }
    return (
      <Alert>
        <FileWarningIcon aria-hidden />
        <AlertTitle>Night report mangler</AlertTitle>
        <AlertDescription>Der er ikke udfyldt en night report for aftenen.</AlertDescription>
      </Alert>
    );
  }

  const by = report.updatedBy ? (report.updatedBy.displayName ?? report.updatedBy.username) : null;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-medium">Night report</h3>
        {by && report.updatedAt ? (
          <p className="text-xs text-muted-foreground">
            Senest gemt af {by} {savedAtFormat.format(new Date(report.updatedAt))}
          </p>
        ) : null}
      </div>
      <dl className="grid gap-3">
        <ReportField label="Stemning">
          {report.moodScore === null ? (
            <MissingValue value={null} />
          ) : (
            <span className="font-medium">{report.moodScore} af 5</span>
          )}
          {report.moodComment?.trim() ? <span className="text-muted-foreground"> · {report.moodComment}</span> : null}
        </ReportField>
        <ReportText label="Aftenens forløb" text={report.narrative} empty="Ikke beskrevet." />
        <ReportText label="Problemer" text={report.problems} empty="Ingen problemer noteret." />
        <ReportText label="Skader" text={report.damages} empty="Ingen skader noteret." />
        <ReportText label="Noter til opfølgning" text={report.followUpNotes} empty="Ingen noter." />
      </dl>
    </div>
  );
}
