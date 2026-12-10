"use client";

import type { KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

const NEXT_KEYS = ["ArrowRight", "ArrowDown"];
const PREVIOUS_KEYS = ["ArrowLeft", "ArrowUp"];

/**
 * A row of mutually exclusive buttons with large touch targets. It follows the WAI-ARIA radio
 * group pattern: the group is one Tab stop (the chosen option, or the first one while nothing
 * is chosen), and the arrow keys move to the next or previous option and choose it.
 */
export function ChoiceGroup<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
}) {
  const checkedIndex = options.findIndex((option) => option.value === value);
  const tabStop = Math.max(checkedIndex, 0);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = NEXT_KEYS.includes(event.key) ? 1 : PREVIOUS_KEYS.includes(event.key) ? -1 : 0;
    if (step === 0) return;
    // The arrow keys would otherwise scroll the page.
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    const option = options[next];
    if (!option) return;
    onChange(option.value);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role='radio']")[next]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {options.map((option, index) => {
        const checked = index === checkedIndex;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "h-11 min-w-11 rounded-lg border px-3 text-sm font-medium transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              checked
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-background hover:bg-muted dark:bg-input/30",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
