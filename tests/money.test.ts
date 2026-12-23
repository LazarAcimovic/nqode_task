import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCents, parseCents } from '../src/money.ts';

test('parses amounts with or without trailing zeros into whole cents', () => {
  assert.equal(parseCents('22'), 2200);
  assert.equal(parseCents('22.00'), 2200);
  assert.equal(parseCents('24.8'), 2480);
  assert.equal(parseCents('22.000'), 2200);
  assert.equal(parseCents('-20.00'), -2000);
});

test('parses amounts that floating point would get wrong', () => {
  assert.equal(parseCents('0.29'), 29);
  assert.equal(parseCents('1.15'), 115);
  assert.equal(parseCents('4.35'), 435);
});

test('rejects text that is not an amount in whole cents', () => {
  for (const text of ['', 'abc', '12,50', '1.005', '.5', '1e3', '--1']) {
    assert.throws(() => parseCents(text), /not an amount/, `accepted "${text}"`);
  }
});

test('formats cents with two decimals and a dot', () => {
  assert.equal(formatCents(2200), '22.00');
  assert.equal(formatCents(2480), '24.80');
  assert.equal(formatCents(5), '0.05');
  assert.equal(formatCents(0), '0.00');
  assert.equal(formatCents(-2000), '-20.00');
  assert.equal(formatCents(-5), '-0.05');
});
