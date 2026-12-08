"use client";

import { useId, useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatOre, parseKroner } from "@/lib/money";

type AmountInputProps = {
  label: string;
  /** Current amount in øre, or null for an empty field. */
  valueOre: number | null;
  /** Called with øre when the text is a valid amount, null when empty. */
  onChange: (ore: number | null) => void;
  /** Allow a negative amount (only the cash difference, FR-036). */
  allowNegative?: boolean;
  /** Error from the server for this field. */
  error?: string;
} & Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode">;

export const AMOUNT_ERROR = "Skriv et beløb i kroner, fx 1.250,50 (højst to decimaler).";

/** Kroner with a decimal comma. Text and more than two decimals are rejected before submit. */
export function AmountInput({
  label,
  valueOre,
  onChange,
  allowNegative,
  error,
  id,
  ...props
}: AmountInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [text, setText] = useState(valueOre === null ? "" : formatOre(valueOre, { currency: false }));
  const [localError, setLocalError] = useState<string>();

  function handleChange(next: string) {
    setText(next);
    if (next.trim() === "") {
      setLocalError(undefined);
      onChange(null);
      return;
    }
    const ore = parseKroner(next, { allowNegative });
    if (ore === null) {
      setLocalError(AMOUNT_ERROR);
      return;
    }
    setLocalError(undefined);
    onChange(ore);
  }

  const message = localError ?? error;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="relative">
        <Input
          {...props}
          id={inputId}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${inputId}-error` : undefined}
          className="h-11 pr-10 text-right text-base tabular-nums"
          onChange={(event) => handleChange(event.target.value)}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          kr.
        </span>
      </div>
      {message ? (
        <p id={`${inputId}-error`} className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  );
}
