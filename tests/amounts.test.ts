import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { documentCategory, numberToCents, toEurCents } from '../src/amounts.ts';
import { factsSchema } from '../src/facts.ts';
import { facts, item } from './helpers.ts';

const rates = { source: 'test', date: '2026-12-22', unitsPerEur: { CZK: 24.435, USD: 1.069 } };

test('accepts complete facts and can be turned into JSON Schema', () => {
  assert.deepEqual(factsSchema.parse(facts()), facts());
  assert.doesNotThrow(() => z.toJSONSchema(factsSchema));
});

test('rejects facts with no line items, a bad time, a bad currency or a zero number of nights', () => {
  for (const bad of [{ items: [] }, { time: '9:00' }, { currency: 'eur' }, { nights: 0 }]) {
    assert.equal(factsSchema.safeParse({ ...facts(), ...bad }).success, false, JSON.stringify(bad));
  }
});

test('picks the category with the largest total, not the one with most lines', () => {
  const items = [item(10, 'meal'), item(10, 'meal'), item(10, 'meal'), item(50, 'accommodation')];
  assert.equal(documentCategory(items), 'accommodation');
});

test('adds up the lines of each category before comparing', () => {
  assert.equal(documentCategory([item(30, 'services'), item(20, 'meal'), item(20, 'meal')]), 'meal');
});

test('on a tie picks the category that appears first on the document', () => {
  assert.equal(documentCategory([item(5, 'transport'), item(10, 'meal'), item(5, 'transport')]), 'transport');
  assert.equal(documentCategory([item(10, 'meal'), item(10, 'transport')]), 'meal');
});

test('gives a credit note with one negative line the category of that line', () => {
  assert.equal(documentCategory([item(-20, 'software')]), 'software');
});

test('gives a credit note with several lines the category of the largest returned amount', () => {
  assert.equal(documentCategory([item(-5, 'meal'), item(-90, 'equipment')]), 'equipment');
});

test('rounds halves away from zero without floating-point error', () => {
  assert.equal(numberToCents(1.005), 101);
  assert.equal(numberToCents(-1.005), -101);
  assert.equal(numberToCents(1.0049), 100);
  assert.equal(numberToCents(0.29), 29);
  assert.equal(numberToCents(22), 2200);
  assert.equal(numberToCents(0.0000001), 0);
});

test('leaves an EUR amount unchanged, even when a rate is printed', () => {
  assert.equal(toEurCents(1234, 'EUR', null, rates), 1234);
  assert.equal(toEurCents(1234, 'EUR', 2, rates), 1234);
});

test('converts with the printed rate before the rates file', () => {
  assert.equal(toEurCents(25000, 'CZK', 25, rates), 1000);
});

test('converts with the rates file when no rate is printed', () => {
  assert.equal(toEurCents(24435, 'CZK', null, rates), 1000);
});

test('rounds a converted half away from zero', () => {
  assert.equal(toEurCents(201, 'USD', 2, rates), 101);
  assert.equal(toEurCents(-201, 'USD', 2, rates), -101);
});

test('gives no amount for a currency without a rate', () => {
  assert.equal(toEurCents(100, 'XYZ', null, rates), undefined);
});
