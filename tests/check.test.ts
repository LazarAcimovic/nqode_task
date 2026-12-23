import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { compareResults } from '../src/check.ts';

const root = join(import.meta.dirname, '..');
const temporary = mkdtempSync(join(tmpdir(), 'check-test-'));
after(() => rmSync(temporary, { recursive: true, force: true }));

const HEADER = 'id,category,amount_eur,decision,reasoning';
const csv = (...rows: string[]) => [HEADER, ...rows, ''].join('\n');
const first = '1,meal,20.00,APPROVED,Fine.';
const second = '2,software,-20.00,MANUAL_REVIEW,"A credit note, check it."';

test('finds no difference when category, amount and decision match', () => {
  const actual = csv('2,software,-20.00,MANUAL_REVIEW,Other words.', first);
  assert.deepEqual(compareResults(csv(first, second), actual), []);
});

test('reads amounts by value, so an expected file without trailing zeros still matches', () => {
  assert.deepEqual(compareResults(csv('1,meal,20,APPROVED,'), csv(first)), []);
});

test('shows the claim, column, expected and actual value of every difference', () => {
  const actual = csv('1,other,21.00,REJECTED,Fine.', second);
  assert.deepEqual(compareResults(csv(first, second), actual), [
    'claim 1, category: expected meal, got other',
    'claim 1, amount_eur: expected 20.00, got 21.00',
    'claim 1, decision: expected APPROVED, got REJECTED',
  ]);
});

test('reports a missing, an extra and a repeated claim', () => {
  assert.deepEqual(compareResults(csv(first, second), csv(first, '3,meal,1.00,APPROVED,x')), [
    'claim 2: missing from the results',
    'claim 3: not in the expected results',
  ]);
  assert.deepEqual(compareResults(csv(first), csv(first, first)), ['claim 1: appears twice in the results']);
});

test('stops and names a missing column', () => {
  assert.throws(() => compareResults(csv(first), 'id,category\n1,meal\n'), /missing column amount_eur/);
});

function check(expected?: string, actual?: string) {
  const folder = mkdtempSync(join(temporary, 'project-'));
  mkdirSync(join(folder, 'tests'));
  if (expected !== undefined) writeFileSync(join(folder, 'tests', 'expected.csv'), expected);
  if (actual !== undefined) writeFileSync(join(folder, 'results.csv'), actual);
  return spawnSync(process.execPath, [join(root, 'src', 'check.ts'), folder], {
    cwd: temporary,
    encoding: 'utf8',
    timeout: 30_000,
  });
}

test('npm run check runs the check', () => {
  const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(scripts.check, 'node src/check.ts');
});

test('exits with 0 without differences', () => {
  const run = check(csv(first), csv(first));
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /1 claim matches/);
});

test('prints the differences and exits with 1', () => {
  const run = check(csv(first), csv('1,meal,20.00,REJECTED,x'));
  assert.equal(run.status, 1);
  assert.match(run.stdout, /claim 1, decision: expected APPROVED, got REJECTED/);
  assert.match(run.stdout, /1 difference\b/);
});

for (const [missing, expected, actual] of [
  ['expected.csv', undefined, csv(first)],
  ['results.csv', csv(first), undefined],
] as const) {
  test(`says in one line that ${missing} is missing`, () => {
    const run = check(expected, actual);
    assert.equal(run.status, 1);
    assert.equal(run.stderr.trim().split('\n').length, 1, run.stderr);
    assert.match(run.stderr, new RegExp(`Missing file: .*${missing.replace('.', '\\.')}`));
  });
}
