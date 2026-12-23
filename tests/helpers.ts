import type { Facts } from '../src/facts.ts';

export type Item = Facts['items'][number];

export function item(amount: number, category: Item['category'], extra: Partial<Item> = {}): Item {
  return { description: `${category} item`, amount, category, isAlcohol: false, isPersonal: false, ...extra };
}

// An ordinary lunch in EUR; the total follows the items unless a test sets it.
export function facts(overrides: Partial<Facts> = {}): Facts {
  const items = overrides.items ?? [item(20, 'meal')];
  return {
    seller: 'Cafe Sun',
    documentNumber: 'R-1',
    date: '2026-12-04',
    time: null,
    documentType: 'receipt',
    currency: 'EUR',
    total: items.reduce((sum, line) => sum + Math.round(line.amount * 100), 0) / 100,
    printedUnitsPerEur: null,
    items,
    transportKind: 'none',
    nights: null,
    clientName: null,
    purposeIsClear: true,
    descriptionMatches: true,
    textAimedAtAi: null,
    ...overrides,
  };
}

export type SentRequest = { url: string; headers: Headers; body: any; signal: AbortSignal; at: number };

type Reply = Response | Error | ((signal: AbortSignal) => Promise<Response>);

// A stand-in for the model service with its own clock, so no test waits for real time.
export function fakeService(...replies: Reply[]) {
  const requests: SentRequest[] = [];
  const waits: number[] = [];
  let time = 0;
  return {
    requests,
    waits,
    apiKey: 'test-key',
    now: () => time,
    wait: async (milliseconds: number) => {
      waits.push(milliseconds);
      time += milliseconds;
    },
    fetch: (async (url: string | URL | Request, init: RequestInit) => {
      const signal = init.signal as AbortSignal;
      const body = JSON.parse(init.body as string);
      requests.push({ url: String(url), headers: new Headers(init.headers), body, signal, at: time });
      const reply = replies.shift();
      if (reply === undefined) throw new Error('the test has no reply left');
      if (reply instanceof Error) throw reply;
      return typeof reply === 'function' ? reply(signal) : reply;
    }) as typeof fetch,
  };
}

export function answer(content: string | object, finishReason = 'STOP'): Response {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  return Response.json({ candidates: [{ finishReason, content: { parts: [{ text }] } }] });
}

export function failure(status: number, error: object = {}, headers: Record<string, string> = {}): Response {
  return Response.json({ error }, { status, headers });
}
