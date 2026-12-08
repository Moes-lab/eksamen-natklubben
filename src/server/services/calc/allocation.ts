import "server-only";

/**
 * Splits `totalOre` evenly on `n` parts (FR-037, Å-08): every part gets floor(T/n), and
 * the first T mod n parts get 1 øre extra, so the parts always sum to exactly T.
 * The caller sorts the receivers by date first.
 */
export function splitEvenly(totalOre: number, n: number): number[] {
  if (!Number.isSafeInteger(totalOre) || totalOre < 0) {
    throw new RangeError(`totalOre must be a whole number ≥ 0: ${totalOre}`);
  }
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError(`n must be a whole number ≥ 1: ${n}`);
  }
  const base = Math.floor(totalOre / n);
  const remainder = totalOre % n;
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0));
}
