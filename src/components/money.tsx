import { MissingValue } from "@/components/missing-value";
import { formatOre } from "@/lib/money";
import { cn } from "@/lib/utils";

/** An amount in øre shown as Danish kroner, e.g. "26.050,00 kr."; null shows "mangler". */
export function Money({ ore, className }: { ore: number | null | undefined; className?: string }) {
  return (
    <MissingValue value={ore} className={cn("tabular-nums", className)}>
      {ore === null || ore === undefined ? null : formatOre(ore)}
    </MissingValue>
  );
}
