"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Filter fields shared by the search, the key figures and the comparison (the dashboard uses the
// URL params too). The filters live in the URL, so a search can be bookmarked, and going back
// from an evening to the list keeps it.

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Search on a text when the typing pauses this long. */
const SEARCH_DELAY_MS = 300;

export const PERIOD_ORDER_MESSAGE = "Til-datoen skal være samme dag som eller efter fra-datoen.";

export type ParamChanges = Record<string, string | null | undefined>;

/**
 * The URL's search params and a setter. The native history API changes the URL without a
 * server round trip, and useSearchParams follows it (Next.js, Linking and Navigating →
 * Native History API). Must be used inside a Suspense boundary.
 */
export function useUrlParams() {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.toString();

  // useSearchParams follows replaceState in a transition. Until it has, the params just written
  // are shown from here, so a box is ticked and an option chosen at once instead of flicking
  // back. `over` is the query they were written over; once the URL has moved on from it (the
  // transition is done, or a link changed the URL), the URL is shown again.
  const [written, setWritten] = useState<{ over: string; query: string } | null>(null);
  if (written !== null && written.over !== urlQuery) setWritten(null);
  const query = written !== null && written.over === urlQuery ? written.query : urlQuery;
  const params = useMemo(() => new URLSearchParams(query), [query]);

  const setParams = useCallback(
    (changes: ParamChanges) => {
      // replaceState updates window.location at once, so building on it keeps two quick
      // changes in a row.
      const next = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === undefined || value === "") next.delete(key);
        else next.set(key, value);
      }
      const nextQuery = next.toString();
      const path = window.location.pathname;
      window.history.replaceState(null, "", nextQuery ? `${path}?${nextQuery}` : path);
      setWritten({ over: urlQuery, query: nextQuery });
    },
    [urlQuery],
  );

  return [params, setParams] as const;
}

/** A positive whole number from the URL, or null. */
export function idParam(value: string | null): number | null {
  const n = Number(value);
  return value && Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** An ISO date from the URL, or null. */
export function dateParam(value: string | null): string | null {
  return value && ISO_DATE.test(value) ? value : null;
}

/** The message for a period that ends before it starts, or null (the API refuses it too). */
export function periodError(from: string | null, to: string | null): string | null {
  return from && to && to < from ? PERIOD_ORDER_MESSAGE : null;
}

export function DateField({
  id,
  label,
  value,
  onChange,
  required = false,
  invalid = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (date: string | null) => void;
  required?: boolean;
  invalid?: boolean;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        required={required}
        aria-invalid={invalid || undefined}
        className="h-11 text-base"
        value={value}
        onChange={(e) => {
          if (ISO_DATE.test(e.target.value)) onChange(e.target.value);
          // An optional field may be cleared; a required one keeps its date.
          else if (e.target.value === "" && !required) onChange(null);
        }}
      />
    </div>
  );
}

/** A text search that reports the trimmed text when the typing pauses. */
export function SearchField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (text: string | null) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value);
  // The text last reported. When it comes back as the value, it is this field's own search, and
  // what has been typed since is kept.
  const [sent, setSent] = useState(value);
  // Follow a value that changes from outside, e.g. when the filters are reset.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    if (value !== sent) {
      setSent(value);
      if (value !== text.trim()) setText(value);
    }
  }

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === value) return;
    const timer = window.setTimeout(() => {
      setSent(trimmed);
      onChange(trimmed === "" ? null : trimmed);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, value, onChange]);

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="search"
        className="h-11 text-base"
        maxLength={120}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}

export function CheckboxField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

/** A period that ends before it starts: said at the fields instead of searching. */
export function PeriodMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm font-medium text-destructive">
      {message}
    </p>
  );
}
