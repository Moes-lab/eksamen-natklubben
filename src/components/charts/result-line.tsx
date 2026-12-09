"use client";

import { ReferenceLine } from "recharts";
import { EvilLineChart } from "@/components/evilcharts/charts/recharts-line-chart";
import type { ChartConfig } from "@/components/evilcharts/ui/recharts-chart";
import type { components } from "@/lib/api/schema";
import { formatAxisKroner, formatDate, formatShortDate, weekdayName } from "@/lib/format";
import { KronerTooltip } from "./kroner-tooltip";

// Contribution and full result per opening day over time. Both can be negative, so the zero
// line is drawn; a missing value (no revenue, or no fixed costs) leaves a gap in the line.

type PeriodDay = components["schemas"]["PeriodDay"];

// Categorical slots 1–2 of the validated reference palette (dataviz skill).
const config = {
  contribution: { label: "Dækningsbidrag", colors: { light: ["#257de0"], dark: ["#338ced"] } },
  fullResult: { label: "Fuldt resultat", colors: { light: ["#f47230"], dark: ["#e76624"] } },
} satisfies ChartConfig;

type Row = {
  day: string;
  tooltipTitle: string;
  contribution: number | null;
  fullResult: number | null;
};

export function ResultLine({ days }: { days: PeriodDay[] }) {
  const data: Row[] = days.map((d) => ({
    day: formatShortDate(d.date),
    tooltipTitle: `${weekdayName(d.weekday)} ${formatDate(d.date)}`,
    contribution: d.contributionOre,
    fullResult: d.fullResultOre,
  }));

  return (
    <EvilLineChart config={config} data={data} className="aspect-auto h-72 w-full" animationType="none">
      <EvilLineChart.Grid strokeDasharray="" />
      <EvilLineChart.XAxis dataKey="day" />
      <EvilLineChart.YAxis tickFormatter={(value: number) => formatAxisKroner(value)} />
      <ReferenceLine y={0} stroke="var(--border)" />
      <KronerTooltip config={config} cursor />
      <EvilLineChart.Legend align="left" />
      <EvilLineChart.Line dataKey="contribution" strokeWidth={2}>
        <EvilLineChart.Dot variant="border" />
        <EvilLineChart.ActiveDot variant="border" />
      </EvilLineChart.Line>
      <EvilLineChart.Line dataKey="fullResult" strokeWidth={2}>
        <EvilLineChart.Dot variant="border" />
        <EvilLineChart.ActiveDot variant="border" />
      </EvilLineChart.Line>
    </EvilLineChart>
  );
}
