import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { KeyRefusedError } from '../src/gemini.ts';
import type { Reader } from '../src/gemini.ts';
import { loadClaims, loadPolicy, loadRates } from '../src/input.ts';
import { runPipeline } from '../src/pipeline.ts';
import type { Reading, Result } from '../src/policy.ts';
import { toCsv, writeResults } from '../src/results.ts';
import { facts, item } from './helpers.ts';

const root = join(import.meta.dirname, '..');
const temporary = mkdtempSync(join(tmpdir(), 'pipeline-test-'));
after(() => rmSync(temporary, { recursive: true, force: true }));

const HEADER = 'id,employee,submitted_date,amount_eur,description,document';
const pdf = (content: string) => `%PDF-1.7 ${content} %%EOF`;

// A project folder with the real limits and rates.
function project(claims: string[], documents: Record<string, string>): string {
  const folder = mkdtempSync(join(temporary, 'project-'));
  mkdirSync(join(folder, 'documents'));
  writeFileSync(join(folder, 'claims.csv'), [HEADER, ...claims, ''].join('\n'));
  for (const name of ['policy.json', 'rates.json']) writeFileSync(join(folder, name), readFileSync(join(root, name)));
  for (const [name, content] of Object.entries(documents)) writeFileSync(join(folder, 'documents', name), content);
  return folder;
}

const meal = (documentNumber: string): Reading => ({ ok: true, facts: facts({ documentNumber }) });

const claims = [
  '1,A,2026-12-04,20.00,fine,ok.pdf',
  '2,A,2026-12-04,30,overclaimed,over.pdf',
  '3,A,2026-12-04,20,first copy,copy-a.pdf',
  '4,A,2026-12-04,20,second copy,copy-b.pdf',
  '5,A,2026-12-04,12.5,damaged,damaged.pdf',
  '6,A,2026-12-04,7,missing,missing.pdf',
  '7,A,2026-12-04,9,model fails,fails.pdf',
  '8,A,2026-12-04,-20,refund,refund.pdf',
  '9,A,2026-12-04,20,scanned once,scan-a.pdf',
  '10,A,2026-12-04,20,scanned twice,scan-b.pdf',
];
const documents = {
  'ok.pdf': pdf('ok'),
  'over.pdf': pdf('over'),
  'copy-a.pdf': pdf('copy'),
  'copy-b.pdf': pdf('copy'),
  'damaged.pdf': '%PDF-1.7 cut off',
  'fails.pdf': pdf('fails'),
  'refund.pdf': pdf('refund'),
  'scan-a.pdf': pdf('scan a'),
  'scan-b.pdf': pdf('scan b'),
};
const readings: Record<string, Reading> = {
  fine: meal('1'),
  overclaimed: meal('2'),
  'first copy': meal('3'),
  'second copy': meal('3'),
  'model fails': { ok: false, reason: 'the AI service stayed unavailable' },
  refund: { ok: true, facts: facts({ documentNumber: '8', items: [item(-20, 'software')] }) },
  'scanned once': meal('9'),
  'scanned twice': meal('9'),
};

async function run() {
  const calls: string[] = [];
  const lines: string[] = [];
  const reader: Reader = async (description) => {
    calls.push(description);
    return readings[description] ?? assert.fail(`unexpected request for ${description}`);
  };
  const folder = project(claims, documents);
  const results = await runPipeline(folder, reader, (line) => lines.push(line));
  return { folder, results, calls, lines };
}

test('gives every claim one result in input order, whatever fails for the others', async () => {
  const { results } = await run();
  assert.deepEqual(
    results.map(({ id, decision }) => `${id} ${decision}`),
    [
      '1 APPROVED',
      '2 REJECTED',
      '3 MANUAL_REVIEW',
      '4 MANUAL_REVIEW',
      '5 MANUAL_REVIEW',
      '6 MANUAL_REVIEW',
      '7 MANUAL_REVIEW',
      '8 MANUAL_REVIEW',
      '9 MANUAL_REVIEW',
      '10 MANUAL_REVIEW',
    ],
  );
});

test('finds duplicates by identical files and by what is printed on them', async () => {
  const { results } = await run();
  const reasoning = (id: string) => results.find((result) => result.id === id)?.reasoning ?? '';
  assert.match(reasoning('3'), /Same document as claim 4\./);
  assert.match(reasoning('10'), /Same document as claim 9\./);
});

test('never sends a document that cannot be read, and says why', async () => {
  const { results, calls } = await run();
  assert.ok(!calls.includes('damaged') && !calls.includes('missing'));
  assert.equal(calls.length, 8);
  assert.match(results[4]?.reasoning ?? '', /the PDF is damaged/);
  assert.match(results[5]?.reasoning ?? '', /the file is missing/);
  assert.match(results[6]?.reasoning ?? '', /the AI service stayed unavailable/);
});

test('reports progress for each claim while reading and after deciding', async () => {
  const { lines } = await run();
  assert.equal(lines.length, 20);
  assert.equal(lines[0], 'Reading 1/10: ok.pdf');
  assert.equal(lines[10], '1/10  claim 1  APPROVED');
  assert.equal(lines[19], '10/10  claim 10  MANUAL_REVIEW');
});

test('passes a refused key on, so that the run stops', async () => {
  const refused: Reader = async () => {
    throw new KeyRefusedError();
  };
  await assert.rejects(runPipeline(project(claims, documents), refused, () => {}), KeyRefusedError);
});

test('writes the columns of the results file with two decimals and quotes around commas', () => {
  const results: Result[] = [
    { id: '1', category: 'meal', amountCents: 2200, decision: 'APPROVED', reasoning: 'Fine.' },
    { id: '2', category: 'software', amountCents: -2000, decision: 'REJECTED', reasoning: 'A "note", here.' },
  ];
  assert.equal(
    toCsv(results),
    'id,category,amount_eur,decision,reasoning\n' +
      '1,meal,22.00,APPROVED,Fine.\n' +
      '2,software,-20.00,REJECTED,"A ""note"", here."\n',
  );
});

test('replaces the results file and leaves no temporary file', () => {
  const folder = mkdtempSync(join(temporary, 'write-'));
  const path = join(folder, 'results.csv');
  writeFileSync(path, 'old');
  writeResults(path, []);
  assert.equal(readFileSync(path, 'utf8'), 'id,category,amount_eur,decision,reasoning\n');
  assert.deepEqual(readdirSync(folder), ['results.csv']);
});

test('names the file when an input file is broken', () => {
  const folder = project([], {});
  for (const name of ['policy.json', 'rates.json']) writeFileSync(join(folder, name), '{ broken');
  writeFileSync(join(folder, 'claims.csv'), `${HEADER}\n1,too,few\n`);
  assert.throws(() => loadPolicy(join(folder, 'policy.json')), /policy\.json/);
  assert.throws(() => loadRates(join(folder, 'rates.json')), /rates\.json/);
  assert.throws(() => loadClaims(join(folder, 'claims.csv')), /claims\.csv/);
});

// Runs the real program on another folder, with the model service replaced inside the child.
function start(folder: string, status: number, key?: string) {
  const body = JSON.stringify({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(facts()) }] } }],
  });
  const fake = `globalThis.fetch = async () => {
    process.stdout.write('REQUEST\\n');
    return new Response(${JSON.stringify(body)}, { status: ${status} });
  };`;
  const env = { ...process.env };
  delete env.GEMINI_API_KEY;
  if (key !== undefined) env.GEMINI_API_KEY = key;
  return spawnSync(
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(fake)}`, join(root, 'src', 'cli.ts'), folder],
    { env, cwd: temporary, encoding: 'utf8', timeout: 30_000 },
  );
}

function oneClaim(): string {
  const folder = project(['1,A,2026-12-04,20,fine,ok.pdf'], { 'ok.pdf': pdf('ok') });
  writeFileSync(join(folder, 'results.csv'), 'old results');
  return folder;
}

function assertStopped(folder: string, run: ReturnType<typeof start>, message: RegExp) {
  assert.equal(run.status, 1);
  assert.match(run.stderr, message);
  assert.equal(run.stderr.trim().split('\n').length, 1, run.stderr);
  assert.equal(readFileSync(join(folder, 'results.csv'), 'utf8'), 'old results');
}

test('npm start runs the command-line entry point', () => {
  const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(scripts.start, 'node src/cli.ts');
});

for (const [name, key] of [['missing', undefined], ['blank', '  ']] as const) {
  test(`stops before any request when the key is ${name}`, () => {
    const folder = oneClaim();
    const run = start(folder, 200, key);
    assertStopped(folder, run, /GEMINI_API_KEY is not set.*\.env/);
    assert.equal(run.stdout, '');
  });
}

test('stops with one line when the key is refused, without showing it', () => {
  const folder = oneClaim();
  const run = start(folder, 401, 'secret-key');
  assertStopped(folder, run, /key was refused/);
  assert.doesNotMatch(run.stdout + run.stderr, /secret-key/);
});

test('stops with one line when an input file is broken', () => {
  const folder = oneClaim();
  writeFileSync(join(folder, 'policy.json'), '{}');
  assertStopped(folder, start(folder, 200, 'key'), /policy\.json/);
});

test('reads the key from .env, writes the results and prints the counts', () => {
  const folder = oneClaim();
  writeFileSync(join(folder, '.env'), 'GEMINI_API_KEY=key-from-file\n');
  const run = start(folder, 200);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /1\/1 {2}claim 1 {2}APPROVED/);
  assert.match(run.stdout, /APPROVED: 1, REJECTED: 0, MANUAL_REVIEW: 0/);
  assert.match(run.stdout, /results\.csv/);
  assert.match(readFileSync(join(folder, 'results.csv'), 'utf8'), /^id,category.*\n1,meal,20\.00,APPROVED,/);
  assert.ok(existsSync(join(folder, 'cache')));
});
