// npm run check: compares results.csv with the hand-checked expected results (PRD §4.5).

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'csv-parse/sync';
import { formatCents, parseCents } from './money.ts';

// The reasoning is not compared.
const COMPARED = ['category', 'amount_eur', 'decision'] as const;

type Row = Record<'id' | (typeof COMPARED)[number], string>;

function readRows(text: string): Row[] {
  return parse<Row>(text, {
    bom: true,
    columns: (header: string[]) => {
      const missing = ['id', ...COMPARED].find((column) => !header.includes(column));
      if (missing) throw new Error(`missing column ${missing}`);
      return header;
    },
  });
}

// Amounts are compared by value, so that 20 and 20.00 are equal.
const value = (row: Row, column: (typeof COMPARED)[number]) =>
  column === 'amount_eur' ? formatCents(parseCents(row[column])) : row[column];

// One line for every difference between the two CSV texts.
export function compareResults(expectedCsv: string, actualCsv: string): string[] {
  const differences: string[] = [];
  const actual = new Map<string, Row>();
  for (const row of readRows(actualCsv)) {
    if (actual.has(row.id)) differences.push(`claim ${row.id}: appears twice in the results`);
    actual.set(row.id, row);
  }

  const expected = readRows(expectedCsv);
  for (const wanted of expected) {
    const got = actual.get(wanted.id);
    if (!got) {
      differences.push(`claim ${wanted.id}: missing from the results`);
      continue;
    }
    for (const column of COMPARED) {
      const [before, after] = [value(wanted, column), value(got, column)];
      if (before !== after) differences.push(`claim ${wanted.id}, ${column}: expected ${before}, got ${after}`);
    }
  }

  const known = new Set(expected.map((row) => row.id));
  for (const id of actual.keys()) {
    if (!known.has(id)) differences.push(`claim ${id}: not in the expected results`);
  }
  return differences;
}

function readInput(path: string): string {
  if (!existsSync(path)) throw new Error(`Missing file: ${path}`);
  return readFileSync(path, 'utf8');
}

function main(): void {
  const folder = resolve(process.argv[2] ?? join(import.meta.dirname, '..'));
  const expected = readInput(join(folder, 'tests', 'expected.csv'));
  const actual = readInput(join(folder, 'results.csv'));
  const differences = compareResults(expected, actual);

  if (differences.length === 0) {
    const count = readRows(expected).length;
    console.log(count === 1 ? '1 claim matches.' : `All ${count} claims match.`);
    return;
  }
  for (const difference of differences) console.log(difference);
  console.log(differences.length === 1 ? '1 difference.' : `${differences.length} differences.`);
  process.exitCode = 1;
}

// Not run when the tests import the comparison.
if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error((error as Error).message.replace(/\s+/g, ' '));
    process.exitCode = 1;
  }
}
