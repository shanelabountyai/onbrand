// Integer arithmetic for the brand checks. This is the one file allowed to divide (brand:lint).
export function idiv(a: number, b: number): number {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b <= 0) {
    throw new RangeError(`idiv needs an integer a >= 0 and an integer b > 0, got ${a} and ${b}`);
  }
  return Math.floor(a / b);
}

// Proportion of a minimum, in basis points, with the remainder dropped.
export const ratioBp = (value: number, minimum: number): number => idiv(value * 10000, minimum);

export type Band = 'pass' | 'warn' | 'fail';

// A ratio at 10000 bp or more passes; within warnBp below that warns; below that fails.
export function band(ratio: number, warnBp: number): Band {
  if (ratio >= 10000) return 'pass';
  if (ratio >= 10000 - warnBp) return 'warn';
  return 'fail';
}
