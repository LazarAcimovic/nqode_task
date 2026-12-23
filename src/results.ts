// The output stage: the results file (PRD §6).

import { renameSync, writeFileSync } from 'node:fs';
import { stringify } from 'csv-stringify/sync';
import { formatCents } from './money.ts';
import type { Result } from './policy.ts';

export function toCsv(results: Result[]): string {
  const rows = results.map(({ id, category, amountCents, decision, reasoning }) => ({
    id,
    category,
    amount_eur: formatCents(amountCents),
    decision,
    reasoning,
  }));
  return stringify(rows, { header: true, columns: ['id', 'category', 'amount_eur', 'decision', 'reasoning'] });
}

// Writes next to the file and renames, so a stopped run never leaves half a results file.
export function writeResults(path: string, results: Result[]): void {
  const temporaryPath = `${path}.tmp`;
  writeFileSync(temporaryPath, toCsv(results), 'utf8');
  renameSync(temporaryPath, path);
}
