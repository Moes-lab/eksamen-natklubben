"use client";

import type { ChartConfig } from "@/components/evilcharts/ui/recharts-chart";
import { ChartTooltip, ChartTooltipContent } from "@/components/evilcharts/ui/recharts-tooltip";
import { formatOre } from "@/lib/money";

/** Every chart row carries its own tooltip title, e.g. "lørdag 03.01.2026". */
export type TooltipRow = { tooltipTitle: string };

/**
 * The hover tooltip for charts whose values are øre: each series with its swatch, its label
 * and the amount in Danish kroner, or "mangler" when the value is missing. The swatch carries
 * the identity; the text stays in the text colours. The series come in the order of the
 * config, and a missing value stays in the list instead of disappearing.
 */
export function KronerTooltip({ config, cursor = false }: { config: ChartConfig; cursor?: boolean }) {
  const order = Object.keys(config);
  return (
    <ChartTooltip
      cursor={cursor}
      filterNull={false}
      itemSorter={(item) => order.indexOf(String(item.dataKey))}
      content={
        <ChartTooltipContent
          labelFormatter={(_, payload) => {
            const row = payload[0]?.payload as Partial<TooltipRow> | undefined;
            return row?.tooltipTitle ?? null;
          }}
          formatter={(value, name, item) => {
            const key = String(item.dataKey ?? name);
            return (
              <div className="flex w-full items-center gap-2">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-[2px]"
                  style={{ background: `var(--color-${key}-0)` }}
                />
                <span className="flex-1 text-muted-foreground">{config[key]?.label ?? key}</span>
                <span className="font-mono font-medium tabular-nums text-foreground">
                  {typeof value === "number" ? formatOre(Math.round(value)) : "mangler"}
                </span>
              </div>
            );
          }}
        />
      }
    />
  );
}
