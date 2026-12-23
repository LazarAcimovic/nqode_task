import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { loadClaims, loadDocument, loadPolicy, loadRates } from '../src/input.ts';

const root = join(import.meta.dirname, '..');
const folder = mkdtempSync(join(tmpdir(), 'input-test-'));
after(() => rmSync(folder, { recursive: true, force: true }));

function fixture(name: string, content: string): string {
  const path = join(folder, name);
  writeFileSync(path, content);
  return path;
}

const HEADER = 'id,employee,submitted_date,amount_eur,description,document';
const claimsFile = (...rows: string[]) => fixture('claims.csv', [HEADER, ...rows, ''].join('\r\n'));
const sha256 = (content: string) => createHash('sha256').update(content).digest('hex');

test('loads a claim with its amount in whole cents', () => {
  const path = claimsFile('1,Petar,2026-12-04,22.00,Lunch,document_1.pdf');
  assert.deepEqual(loadClaims(path), [
    {
      id: '1',
      employee: 'Petar',
      submittedDate: '2026-12-04',
      amountCents: 2200,
      description: 'Lunch',
      document: 'document_1.pdf',
    },
  ]);
});

test('accepts amounts with or without trailing zeros and negative amounts', () => {
  const path = claimsFile(
    '1,A,2026-12-04,22,x,a.pdf',
    '2,A,2026-12-04,22.00,x,a.pdf',
    '3,A,2026-12-04,24.8,x,a.pdf',
    '4,A,2026-12-04,-20.00,x,a.pdf',
  );
  assert.deepEqual(
    loadClaims(path).map((claim) => claim.amountCents),
    [2200, 2200, 2480, -2000],
  );
});

test('keeps commas in quoted descriptions and non-ASCII names', () => {
  const path = claimsFile('1,Đorđe,2026-12-04,22,"Lunch with client, Beta Ltd",a.pdf');
  const [claim] = loadClaims(path);
  assert.equal(claim?.employee, 'Đorđe');
  assert.equal(claim?.description, 'Lunch with client, Beta Ltd');
});

test('ignores a byte order mark at the start of the claims file', () => {
  const path = fixture('bom.csv', `\uFEFF${HEADER}\n1,A,2026-12-04,22,x,a.pdf\n`);
  assert.equal(loadClaims(path)[0]?.id, '1');
});

test('loads all 40 claims of the real input file', () => {
  const claims = loadClaims(join(root, 'claims.csv'));
  assert.equal(claims.length, 40);
  const documents = readdirSync(join(root, 'documents'));
  for (const claim of claims) assert.ok(documents.includes(claim.document), claim.document);
});

test('stops and names a missing column', () => {
  const path = fixture('missing.csv', 'id,employee,submitted_date,description,document\n1,A,d,x,a.pdf\n');
  assert.throws(() => loadClaims(path), /missing column amount_eur/);
});

test('stops and names the row and column of an amount that is not a number', () => {
  const path = claimsFile('1,A,2026-12-04,22,x,a.pdf', '2,A,2026-12-04,abc,x,a.pdf');
  assert.throws(() => loadClaims(path), /row 3, column amount_eur: "abc"/);
});

test('stops and names the row of an empty id', () => {
  const path = claimsFile(',A,2026-12-04,22,x,a.pdf');
  assert.throws(() => loadClaims(path), /row 2, column id/);
});

test('stops and names the row of a repeated id', () => {
  const path = claimsFile('7,A,2026-12-04,22,x,a.pdf', '7,B,2026-12-04,23,y,b.pdf');
  assert.throws(() => loadClaims(path), /row 3: repeated id "7"/);
});

test('loads every limit from policy.json, with amounts in cents', () => {
  assert.deepEqual(loadPolicy(join(root, 'policy.json')), {
    mealLimitCents: 3000,
    clientMealLimitCents: 8000,
    accommodationPerNightLimitCents: 12000,
    largePurchaseLimitCents: 20000,
    conversionTolerancePercent: 2,
    nightTaxiFrom: '22:00',
    nightTaxiUntil: '06:00',
  });
});

test('stops and names a limit that is missing or invalid in the policy file', () => {
  const valid = {
    mealLimitEur: 30,
    clientMealLimitEur: 80,
    accommodationPerNightLimitEur: 120,
    largePurchaseLimitEur: 200,
    conversionTolerancePercent: 2,
    nightTaxiFrom: '22:00',
    nightTaxiUntil: '06:00',
  };
  const load = (content: object) => () => loadPolicy(fixture('policy.json', JSON.stringify(content)));
  assert.doesNotThrow(load(valid));
  assert.throws(load({ ...valid, mealLimitEur: undefined }), /mealLimitEur/);
  assert.throws(load({ ...valid, clientMealLimitEur: '80' }), /clientMealLimitEur/);
  assert.throws(load({ ...valid, largePurchaseLimitEur: 200.005 }), /largePurchaseLimitEur/);
  assert.throws(load({ ...valid, nightTaxiFrom: '25:00' }), /nightTaxiFrom/);
});

test('loads the rates with their source and date', () => {
  const rates = loadRates(join(root, 'rates.json'));
  assert.equal(rates.source, 'European Central Bank euro reference rates');
  assert.equal(rates.date, '2026-12-22');
  assert.deepEqual(rates.unitsPerEur, {
    USD: 1.069,
    CZK: 24.435,
    DKK: 7.4757,
    GBP: 0.83609,
    HUF: 366.55,
    PLN: 4.4338,
    RON: 5.349,
    SEK: 11.2555,
    CHF: 0.9247,
    NOK: 10.609,
    TRY: 55.0132,
  });
});

test('stops and names what is wrong in the rates file', () => {
  const valid = { source: 'bank', date: '2026-12-22', unitsPerEur: { USD: 1.069 } };
  const load = (content: object) => () => loadRates(fixture('rates.json', JSON.stringify(content)));
  assert.doesNotThrow(load(valid));
  assert.throws(load({ ...valid, source: undefined }), /source/);
  assert.throws(load({ ...valid, date: '22.12.2026' }), /date/);
  assert.throws(load({ ...valid, unitsPerEur: { USD: 0 } }), /USD/);
});

test('loads a readable PDF with its bytes and SHA-256 hash', () => {
  const content = '%PDF-1.7\nbody\n%%EOF\n';
  assert.deepEqual(loadDocument(fixture('good.pdf', content)), {
    ok: true,
    bytes: Buffer.from(content),
    hash: sha256(content),
  });
});

test('loads every real document', () => {
  for (const name of readdirSync(join(root, 'documents'))) {
    assert.equal(loadDocument(join(root, 'documents', name)).ok, true, name);
  }
});

test('gives a reason for a missing PDF', () => {
  assert.deepEqual(loadDocument(join(folder, 'nothing.pdf')), { ok: false, reason: 'the file is missing' });
});

test('gives a reason instead of an exception when the path cannot be read', () => {
  assert.deepEqual(loadDocument(folder), { ok: false, reason: 'the file cannot be read' });
});

test('gives a reason and the hash for a file that is not a valid PDF', () => {
  const cases: [content: string, reason: string][] = [
    ['', 'the file is empty'],
    ['just text %%EOF', 'the file is not a PDF'],
    ['%PDF-1.7\ncut off in the middle', 'the PDF is damaged'],
  ];
  for (const [content, reason] of cases) {
    assert.deepEqual(loadDocument(fixture('bad.pdf', content)), { ok: false, reason, hash: sha256(content) });
  }
});
