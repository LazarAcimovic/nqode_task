import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { cacheKey } from '../src/cache.ts';
import { createReader } from '../src/gemini.ts';
import { answer, facts, failure, fakeService } from './helpers.ts';

const root = mkdtempSync(join(tmpdir(), 'cache-test-'));
after(() => rmSync(root, { recursive: true, force: true }));

// A folder that does not exist yet, as on the first run.
const newFolder = () => join(mkdtempSync(join(root, 'run-')), 'cache');
const pdf = Buffer.from('%PDF-1.7 test %%EOF');
const success = { ok: true, facts: facts() };

function setUp(cacheFolder: string, ...replies: Parameters<typeof fakeService>) {
  const service = fakeService(...replies);
  return { service, read: createReader({ ...service, cacheFolder }) };
}

test('reuses a saved answer in the same and a later run, without a request or waiting', async () => {
  const folder = newFolder();
  const first = setUp(folder, answer(facts()));
  assert.deepEqual(await first.read('Lunch', pdf, 'a'), success);
  assert.deepEqual(await first.read('Lunch', pdf, 'a'), success);
  assert.equal(first.service.requests.length, 1);

  const second = setUp(folder);
  assert.deepEqual(await second.read('Lunch', pdf, 'a'), success);
  assert.equal(second.service.requests.length, 0);
  assert.deepEqual([...first.service.waits, ...second.service.waits], []);
});

test('saves the answer as soon as it arrives', async () => {
  const folder = newFolder();
  await setUp(folder, answer(facts())).read('Lunch', pdf, 'a');
  assert.equal(readdirSync(folder).length, 1);
});

test('asks again when the PDF or the description changes', async () => {
  const { service, read } = setUp(newFolder(), answer(facts()), answer(facts()), answer(facts()));
  await read('Lunch', pdf, 'a');
  await read('Lunch', pdf, 'b');
  await read('Dinner', pdf, 'a');
  assert.equal(service.requests.length, 3);
});

test('gives a new key when the document, description, prompt, schema or model changes', () => {
  const parts = { documentHash: 'a', description: 'Lunch', prompt: 'p', schema: { type: 'object' }, model: 'm' };
  const changes = [
    {},
    { documentHash: 'b' },
    { description: 'Dinner' },
    { prompt: 'q' },
    { schema: { type: 'array' } },
    { model: 'n' },
  ];
  const keys = changes.map((change) => cacheKey({ ...parts, ...change }));
  assert.equal(new Set(keys).size, changes.length);
  assert.equal(cacheKey({ ...parts }), keys[0]);
});

test('does not save a failure', async () => {
  const folder = newFolder();
  const failed = setUp(folder, answer('no'), answer('no'), failure(404));
  await failed.read('Lunch', pdf, 'a');
  await failed.read('Lunch', pdf, 'a');
  const retried = setUp(folder, answer(facts()));
  assert.deepEqual(await retried.read('Lunch', pdf, 'a'), success);
  assert.equal(retried.service.requests.length, 1);
});

test('ignores a damaged saved file and asks again', async () => {
  for (const damaged of ['{"seller":', '{"seller":"x"}']) {
    const folder = newFolder();
    await setUp(folder, answer(facts())).read('Lunch', pdf, 'a');
    const [name] = readdirSync(folder);
    assert.ok(name);
    writeFileSync(join(folder, name), damaged);

    const { service, read } = setUp(folder, answer(facts()));
    assert.deepEqual(await read('Lunch', pdf, 'a'), success);
    assert.equal(service.requests.length, 1);
    assert.deepEqual(JSON.parse(readFileSync(join(folder, name), 'utf8')), facts());
  }
});

test('never writes the key to a saved answer', async () => {
  const folder = newFolder();
  await setUp(folder, answer(facts())).read('Lunch', pdf, 'a');
  for (const name of readdirSync(folder)) assert.doesNotMatch(readFileSync(join(folder, name), 'utf8'), /test-key/);
});

test('still gives saved answers after the service is found to be down', async () => {
  const folder = newFolder();
  await setUp(folder, answer(facts())).read('Lunch', pdf, 'saved');
  const busy = Array.from({ length: 18 }, () => failure(503));
  const { read } = setUp(folder, ...busy);
  for (const hash of ['a', 'b', 'c']) await read('Lunch', pdf, hash);
  assert.deepEqual(await read('Lunch', pdf, 'saved'), success);
});
