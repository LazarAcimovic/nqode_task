import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDuplicates } from '../src/duplicates.ts';
import { facts } from './helpers.ts';

const found = (documents: Parameters<typeof findDuplicates>[0]) => Object.fromEntries(findDuplicates(documents));

test('finds identical files by hash and tells every copy the other claim ids', () => {
  const documents = [{ id: '1', hash: 'a' }, { id: '2', hash: 'b' }, { id: '3', hash: 'a' }, { id: '4', hash: 'a' }];
  assert.deepEqual(found(documents), { '1': ['3', '4'], '2': [], '3': ['1', '4'], '4': ['1', '3'] });
});

test('finds different files with the same seller, number, date and total, ignoring case and spaces', () => {
  const documents = [
    { id: '1', hash: 'a', facts: facts({ seller: 'Cafe Sun', documentNumber: 'R 1' }) },
    { id: '2', hash: 'b', facts: facts({ seller: '  cafe   SUN ', documentNumber: ' r  1 ' }) },
  ];
  assert.deepEqual(found(documents), { '1': ['2'], '2': ['1'] });
});

test('keeps documents apart when seller, number, date or total differ', () => {
  const documents = [
    { id: '1', hash: 'a', facts: facts() },
    { id: '2', hash: 'b', facts: facts({ seller: 'Other' }) },
    { id: '3', hash: 'c', facts: facts({ documentNumber: 'R-2' }) },
    { id: '4', hash: 'd', facts: facts({ date: '2026-12-05' }) },
    { id: '5', hash: 'e', facts: facts({ total: 20.01 }) },
  ];
  assert.deepEqual(found(documents), { '1': [], '2': [], '3': [], '4': [], '5': [] });
});

test('never makes two documents equal through an empty document number', () => {
  const documents = [
    { id: '1', hash: 'a', facts: facts({ documentNumber: '' }) },
    { id: '2', hash: 'b', facts: facts({ documentNumber: '  ' }) },
  ];
  assert.deepEqual(found(documents), { '1': [], '2': [] });
});

test('finds an unreadable document by its file hash and ignores claims without a file', () => {
  const documents = [{ id: '1', hash: 'a' }, { id: '2', hash: 'a', facts: facts() }, { id: '3' }, { id: '4' }];
  assert.deepEqual(found(documents), { '1': ['2'], '2': ['1'], '3': [], '4': [] });
});

test('links copies found by hash with copies found by their contents', () => {
  const documents = [
    { id: '1', hash: 'a' },
    { id: '2', hash: 'a', facts: facts() },
    { id: '3', hash: 'b', facts: facts() },
  ];
  assert.deepEqual(found(documents), { '1': ['2', '3'], '2': ['1', '3'], '3': ['1', '2'] });
});
