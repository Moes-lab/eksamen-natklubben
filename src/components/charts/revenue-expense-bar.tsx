"use client";

import { EvilBarChart } from "@/components/evilcharts/charts/recharts-bar-chart";
import type { ChartConfig } from "@/components/evilcharts/ui/recharts-chart";
import { ChartLegend, ChartLegendContent } from "@/components/evilcharts/ui/recharts-legend";
import type { components } from "@/lib/api/schema";
import { formatAxisKroner, formatDate, formatShortDate, weekdayName } from "@/lib/format";
import { KronerTooltip } from "./kroner-tooltip";

// Revenue split into entrance, bar and wardrobe (one stack) against the evening's expenses
// plus the share of the fixed costs (another stack), per opening day (quickstart V6).
// Values are øre; the table under the charts shows the same numbers (the table view).

type PeriodDay = components["schemas"]["PeriodDay"];

// Categorical slots 1–5 of the validated reference palette (dataviz skill), with their own
// steps for dark mode. Validated adjacent-pair CVD ΔE ≥ 11 in both modes.
const config = {
  entrance: { label: "Entré", colors: { light: ["#257de0"], dark: ["#338ced"] } },
  bar: { label: "Bar", colors: { light: ["#f47230"], dark: ["#e76624"] } },
  wardrobe: { label: "Garderobe", colors: { light: ["#00b894"], dark: ["#00a888"] } },
  expenses: { label: "Aftenens udgifter", colors: { light: ["#f2a600"], dark: ["#d28e05"] } },
  share: { label: "Andel af faste udgifter", colors: { light: ["#ee7fac"], dark: ["#e24d8b"] } },
} satisfies ChartConfig;

/** The legend follows the stacking order (bottom to top), not the alphabet. */
const SERIES: string[] = Object.keys(config);

type Row = {
  day: string;
  tooltipTitle: string;
  entrance: number | null;
  bar: number | null;
  wardrobe: number | null;
  expenses: number;
  share: number | null;
};

/** Thin bars (at most 24 px) in two stacks per day. */
const REVENUE = { stackId: "revenue", maxBarSize: 24 };
const EXPENSES = { stackId: "expenses", maxBarSize: 24 };

export function RevenueExpenseBar({ days }: { days: PeriodDay[] }) {
  const data: Row[] = days.map((d) => ({
    day: formatShortDate(d.date),
    tooltipTitle: `${weekdayName(d.weekday)} ${formatDate(d.date)}`,
    entrance: d.entranceOre,
    bar: d.barOre,
    wardrobe: d.wardrobeOre,
    expenses: d.nightExpensesOre,
    share: d.fixedCostShareOre,
  }));

  return (
    <EvilBarChart config={config} data={data} className="aspect-auto h-72 w-full" animationType="none" barGap={2}>
      <EvilBarChart.Grid strokeDasharray="" />
      <EvilBarChart.XAxis dataKey="day" />
      <EvilBarChart.YAxis tickFormatter={(value: number) => formatAxisKroner(value)} />
      <KronerTooltip config={config} />
      <ChartLegend
        verticalAlign="top"
        align="left"
        itemSorter={(item) => SERIES.indexOf(String(item.dataKey))}
        content={<ChartLegendContent selected={null} className="flex-wrap gap-x-4 gap-y-1" />}
      />
      <EvilBarChart.Bar dataKey="entrance" barProps={REVENUE} />
      <EvilBarChart.Bar dataKey="bar" barProps={REVENUE} />
      <EvilBarChart.Bar dataKey="wardrobe" barProps={REVENUE} />
      <EvilBarChart.Bar dataKey="expenses" barProps={EXPENSES} />
      <EvilBarChart.Bar dataKey="share" barProps={EXPENSES} />
    </EvilBarChart>
  );
}
