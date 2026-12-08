import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Shows the value, or "mangler" for null/undefined – never 0 or an empty string (FR-016). */
export function MissingValue({
  value,
  children,
  className,
}: {
  value: unknown;
  /** Rendered instead of `value` when it is present. */
  children?: ReactNode;
  className?: string;
}) {
  if (value === null || value === undefined) {
    return <span className={cn("text-muted-foreground italic", className)}>mangler</span>;
  }
  return <span className={className}>{children ?? String(value)}</span>;
}
