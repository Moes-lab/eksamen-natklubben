import { Fragment } from "react";
import { MissingValue } from "@/components/missing-value";
import { formatOre } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * An amount in øre shown as Danish kroner, e.g. "26.050,00 kr."; null shows "mangler". A long
 * amount in a narrow box may wrap after a thousands separator instead of being cut off or
 * running into its neighbour (WCAG 1.4.10 and 1.4.12). <wbr> adds no text, so the amount reads
 * and copies as before.
 */
export function Money({ ore, className }: { ore: number | null | undefined; className?: string }) {
  if (ore === null || ore === undefined) return <MissingValue value={ore} className={cn("tabular-nums", className)} />;
  const groups = formatOre(ore).split(/(?<=\d\.)(?=\d)/);
  return (
    <MissingValue value={ore} className={cn("tabular-nums", className)}>
      {groups.map((group, i) => (
        <Fragment key={i}>
          {i > 0 ? <wbr /> : null}
          {group}
        </Fragment>
      ))}
    </MissingValue>
  );
}
