import "server-only";

// Ratios are only computed when every input exists and the denominator is not 0;
// otherwise the value is "mangler" (null) (data-model.md, Beregnede værdier).

/** a / b rounded half up to a whole number. null if an input is missing or b is 0. */
export function divideRoundHalfUp(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b === 0) return null;
  const sign = b < 0 ? -1 : 1;
  const num = a * sign;
  const den = b * sign;
  // floor((2a + b) / 2b) rounds half up for any sign of a when b > 0.
  return Math.floor((2 * num + den) / (2 * den));
}

/** Bar sales = main bar + backyard. Missing if one of them is missing. */
export function barSales(mainBarOre: number | null, backyardOre: number | null): number | null {
  if (mainBarOre === null || backyardOre === null) return null;
  return mainBarOre + backyardOre;
}

/** Amount per guest in øre, rounded half up to the nearest øre. */
export function perGuest(amountOre: number | null, guests: number | null): number | null {
  return divideRoundHalfUp(amountOre, guests);
}

/** part / whole as a percentage with one decimal, e.g. 23.4. */
export function percentShare(part: number | null, whole: number | null): number | null {
  const tenths = divideRoundHalfUp(part === null ? null : part * 1000, whole);
  return tenths === null ? null : tenths / 10;
}
