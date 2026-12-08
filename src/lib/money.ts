// Amounts are integers in øre everywhere; the UI shows and accepts kroner with a decimal
// comma (da-DK). Never use floating point for money (research R-06, constitution III).

const groupFormat = new Intl.NumberFormat("da-DK", { useGrouping: true, maximumFractionDigits: 0 });

// Optional minus, digits with optional "." thousands separators in groups of three,
// optional decimal comma with one or two digits. Examples: "1.234,56", "26050", "-70,00".
const KRONER_PATTERN = /^(-)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

export type ParseKronerOptions = {
  /** Allow negative amounts. Only the cash difference may be negative (FR-036). */
  allowNegative?: boolean;
};

/**
 * Parses kroner written the Danish way into øre. Returns null for text, more than two
 * decimals, malformed thousands separators and negative amounts (unless allowed) (FR-015).
 */
export function parseKroner(input: string, options: ParseKronerOptions = {}): number | null {
  const match = KRONER_PATTERN.exec(input.trim().replace(/−/g, "-"));
  if (!match) return null;

  const [, minus, kronerPart, decimals = ""] = match;
  if (minus && !options.allowNegative) return null;

  const kroner = Number(kronerPart.replaceAll(".", ""));
  const ore = kroner * 100 + Number(decimals.padEnd(2, "0"));
  if (!Number.isSafeInteger(ore)) return null;

  // Avoid returning -0 for "-0,00".
  return minus && ore !== 0 ? -ore : ore;
}

export type FormatOreOptions = {
  /** Append " kr." (default true). */
  currency?: boolean;
};

/** Formats øre as Danish kroner, e.g. 2605000 → "26.050,00 kr." */
export function formatOre(ore: number, options: FormatOreOptions = {}): string {
  if (!Number.isSafeInteger(ore)) {
    throw new RangeError(`Amount must be a whole number of øre: ${ore}`);
  }
  const abs = Math.abs(ore);
  const kroner = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, "0");
  const text = `${ore < 0 ? "-" : ""}${groupFormat.format(kroner)},${rest}`;
  return options.currency === false ? text : `${text} kr.`;
}
