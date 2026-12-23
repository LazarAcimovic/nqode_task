// Money is held in whole cents. Text is split into digits, so no floating point is involved.

const AMOUNT = /^(-?)(\d+)(?:\.(\d{1,2})0*)?$/;

export function parseCents(text: string): number {
  const match = AMOUNT.exec(text);
  if (!match) throw new Error(`"${text}" is not an amount in whole cents`);
  const [, sign, units, decimals = ''] = match;
  const cents = Number(units) * 100 + Number(decimals.padEnd(2, '0'));
  return sign ? -cents : cents;
}

export function formatCents(cents: number): string {
  const digits = String(Math.abs(cents)).padStart(3, '0');
  return `${cents < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
