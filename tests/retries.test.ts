import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReader, KeyRefusedError } from '../src/gemini.ts';
import { answer, facts, failure, fakeService } from './helpers.ts';

const pdf = Buffer.from('%PDF-1.7 test %%EOF');
const call = (read: ReturnType<typeof createReader>) => read('Team lunch', pdf, 'hash');
const success = { ok: true, facts: facts() };
const unavailable = { ok: false, reason: 'the AI service stayed unavailable' };
const notCalled = { ok: false, reason: 'the AI service was not called because it stayed unavailable' };
const rejected = { ok: false, reason: 'the AI service rejected the request' };
const busy = () => failure(503, { status: 'UNAVAILABLE' });
const sixBusy = () => Array.from({ length: 6 }, busy);
const starts = (service: ReturnType<typeof fakeService>) => service.requests.map((request) => request.at);

test('starts requests at least 5 seconds apart, across claims and repeated answers', async () => {
  const service = fakeService(answer(facts()), answer('no'), answer(facts()), answer(facts()));
  const read = createReader(service);
  await call(read);
  await call(read);
  await call(read);
  assert.deepEqual(starts(service), [0, 5000, 10000, 15000]);
});

test('waits only for what is left of the 5 seconds', async () => {
  const service = fakeService(answer(facts()), answer(facts()), answer(facts()));
  const read = createReader(service);
  await call(read);
  await service.wait(3000);
  await call(read);
  await service.wait(9000);
  await call(read);
  assert.deepEqual(service.waits, [3000, 2000, 9000]);
});

test('retries 5 times with growing waits and then fails without an exception', async () => {
  const service = fakeService(...sixBusy());
  assert.deepEqual(await call(createReader(service)), unavailable);
  assert.deepEqual(service.waits, [5000, 10000, 20000, 40000, 60000]);
  assert.equal(service.requests.length, 6);
});

const temporary: [string, () => Response | Error | ((signal: AbortSignal) => Promise<Response>)][] = [
  ['HTTP 429', () => failure(429)],
  ['HTTP 500', () => failure(500)],
  ['HTTP 503', busy],
  ['a network error', () => new TypeError('fetch failed')],
  [
    'a connection lost while reading the answer',
    () => async () => new Response(new ReadableStream({ start: (stream) => stream.error(new TypeError('lost')) })),
  ],
];

for (const [name, reply] of temporary) {
  test(`retries after ${name}`, async () => {
    const service = fakeService(reply(), answer(facts()));
    assert.deepEqual(await call(createReader(service)), success);
    assert.deepEqual(starts(service), [0, 5000]);
  });
}

// A reply that arrives only when the request is given up.
const hangs = (started: () => void) => (signal: AbortSignal) =>
  new Promise<Response>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
    started();
  });

// Headers arrive at once, the body never does.
const hangsInBody = (started: () => void) => async (signal: AbortSignal) =>
  new Response(
    new ReadableStream({
      start: (stream) => {
        signal.addEventListener('abort', () => stream.error(signal.reason));
        started();
      },
    }),
  );

for (const [name, reply] of [['the response', hangs], ['the response body', hangsInBody]] as const) {
  test(`gives up after 60 seconds without ${name} and retries`, async (context) => {
    context.mock.timers.enable({ apis: ['setTimeout'] });
    const { promise: started, resolve } = Promise.withResolvers<void>();
    const service = fakeService(reply(resolve), answer(facts()));
    const result = call(createReader(service));
    await started;
    context.mock.timers.tick(59_999);
    assert.equal(service.requests[0]?.signal.aborted, false);
    context.mock.timers.tick(1);
    assert.equal(service.requests[0]?.signal.aborted, true);
    assert.deepEqual(await result, success);
  });
}

const askedWaits: [string, () => Response, number][] = [
  ['the Retry-After header in seconds', () => failure(429, {}, { 'retry-after': '30' }), 30000],
  ['the Retry-After header as a date', () => failure(503, {}, { 'retry-after': new Date(45000).toUTCString() }), 45000],
  [
    'the retryDelay in the error body',
    () => failure(429, { details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '17s' }] }),
    17000,
  ],
  ['no less than the usual wait', () => failure(429, {}, { 'retry-after': '1' }), 5000],
];

for (const [name, reply, expected] of askedWaits) {
  test(`waits as the service asks: ${name}`, async () => {
    const service = fakeService(reply(), answer(facts()));
    await call(createReader(service));
    assert.deepEqual(service.waits, [expected]);
  });
}

for (const status of [400, 404]) {
  test(`does not retry HTTP ${status}`, async () => {
    const service = fakeService(failure(status, { status: 'INVALID_ARGUMENT' }));
    assert.deepEqual(await call(createReader(service)), rejected);
    assert.equal(service.requests.length, 1);
  });
}

const refusals: [string, () => Response][] = [
  ['400 with an invalid key reason', () => failure(400, { details: [{ reason: 'API_KEY_INVALID' }] })],
  ['400 with an invalid key message', () => failure(400, { message: 'API key not valid. Pass a valid API key.' })],
  ['401', () => failure(401)],
  ['403', () => failure(403, { message: 'key test-key is blocked' })],
];

for (const [name, reply] of refusals) {
  test(`stops the run at once on a refused key: ${name}`, async () => {
    const service = fakeService(reply());
    await assert.rejects(call(createReader(service)), (error) => {
      assert.ok(error instanceof KeyRefusedError);
      assert.match(error.message, /GEMINI_API_KEY/);
      assert.doesNotMatch(error.message, /test-key/);
      return true;
    });
    assert.equal(service.requests.length, 1);
  });
}

test('stops calling the service after 3 claims in a row run out of retries', async () => {
  const service = fakeService(...sixBusy(), ...sixBusy(), ...sixBusy());
  const read = createReader(service);
  for (let claim = 0; claim < 3; claim += 1) assert.deepEqual(await call(read), unavailable);
  assert.deepEqual(await call(read), notCalled);
  assert.deepEqual(await call(read), notCalled);
  assert.equal(service.requests.length, 18);
});

test('starts counting again after a success', async () => {
  const service = fakeService(...sixBusy(), ...sixBusy(), answer(facts()), ...sixBusy(), answer(facts()));
  const read = createReader(service);
  await call(read);
  await call(read);
  assert.deepEqual(await call(read), success);
  await call(read);
  assert.deepEqual(await call(read), success);
});

test('does not count unusable answers or rejected requests towards the 3 failed claims', async () => {
  const bad = () => [answer('no'), answer('no')];
  const service = fakeService(...bad(), ...bad(), ...bad(), failure(404), failure(404), failure(404), answer(facts()));
  const read = createReader(service);
  for (let claim = 0; claim < 6; claim += 1) await call(read);
  assert.deepEqual(await call(read), success);
});
