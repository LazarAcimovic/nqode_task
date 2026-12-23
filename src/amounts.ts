// The category of a document and the conversion of its amounts to EUR cents.

import type { Category, LineItem } from './facts.ts';
import type { Rates } from './input.ts';

// Divides and rounds halves away from zero. The divisor is positive.
function divideRounded(dividend: bigint, divisor: bigint): number {
  const magnitude = dividend < 0n ? -dividend : dividend;
  const rounded = (magnitude * 2n + divisor) / (divisor * 2n);
  return Number(dividend < 0n ? -rounded : rounded);
}

// Splits a number into an integer and a power of ten through its decimal text, so that
// 1.005 stays 1.005 and is not the binary value just below it.
function toDecimal(value: number): { digits: bigint; scale: bigint } {
  // Only tiny values are written with an exponent here, and they are zero cents.
  const text = Math.abs(value) < 1e-6 ? '0' : String(value);
  const [units, decimals = ''] = text.split('.');
  return { digits: BigInt(units + decimals), scale: 10n ** BigInt(decimals.length) };
}

export function numberToCents(value: number): number {
  const { digits, scale } = toDecimal(value);
  return divideRounded(digits * 100n, scale);
}

export function toEurCents(
  cents: number,
  currency: string,
  printedUnitsPerEur: number | null,
  rates: Rates,
): number | undefined {
  if (currency === 'EUR') return cents;
  const unitsPerEur = printedUnitsPerEur ?? rates.unitsPerEur[currency];
  if (unitsPerEur === undefined) return undefined;
  const { digits, scale } = toDecimal(unitsPerEur);
  return divideRounded(BigInt(cents) * scale, digits);
}

export function sumCents(items: LineItem[]): number {
  return items.reduce((sum, line) => sum + numberToCents(line.amount), 0);
}

// The category with the largest total; on a tie, the one that appears first.
export function documentCategory(items: LineItem[]): Category {
  // On a credit note the amounts are negative, so the largest one is the most negative.
  const sign = sumCents(items) < 0 ? -1 : 1;
  const totals = new Map<Category, number>();
  for (const line of items) {
    totals.set(line.category, (totals.get(line.category) ?? 0) + sign * numberToCents(line.amount));
  }
  // A Map keeps the order of first appearance and the sort is stable.
  const [first] = [...totals].sort(([, a], [, b]) => b - a);
  return first?.[0] ?? 'other';
}
