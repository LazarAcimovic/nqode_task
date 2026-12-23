// The extract stage: asks the model for the facts of one claim's document.

import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { cacheKey, loadFacts, saveFacts } from './cache.ts';
import { factsSchema } from './facts.ts';
import type { Facts } from './facts.ts';
import type { Reading } from './policy.ts';
import { buildPrompt } from './prompt.ts';

export const MODEL = 'gemini-flash-lite-latest';

const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

// The numbers of PRD §7.
const MIN_GAP_MS = 5_000;
const TIMEOUT_MS = 60_000;
const RETRY_WAITS_MS = [5_000, 10_000, 20_000, 40_000, 60_000];
const TEMPORARY_STATUSES = [429, 500, 503];
// After this many claims in a row run out of retries, the service counts as down (PRD §4.2).
const MAX_FAILED_CLAIMS_IN_A_ROW = 3;

export class KeyRefusedError extends Error {
  override name = 'KeyRefusedError';

  constructor() {
    super('The Gemini API key was refused. Check GEMINI_API_KEY in the .env file.');
  }
}

function isKeyRefused(status: number, body: string): boolean {
  return status === 401 || status === 403 || (status === 400 && /API_KEY_INVALID|API key not valid/.test(body));
}

type ErrorBody = { error?: { details?: { '@type'?: string; retryDelay?: string }[] } } | null;

// How long the service asks to wait, from the Retry-After header or Gemini's retryDelay.
function askedWaitMs(headers: Headers, body: string, now: number): number {
  const header = headers.get('retry-after') ?? '';
  const afterHeader = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now;

  let afterBody = 0;
  try {
    const details = (JSON.parse(body) as ErrorBody)?.error?.details;
    const retryInfo = details?.find((detail) => detail['@type']?.endsWith('RetryInfo'));
    afterBody = parseFloat(retryInfo?.retryDelay ?? '') * 1000; // written as "17s"
  } catch {
    // An error body that is not JSON asks for nothing.
  }

  return Math.max(0, ...[afterHeader, afterBody].filter(Number.isFinite));
}

type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: string[];
  description?: string;
  minItems?: number;
  minimum?: number;
  maximum?: number;
  anyOf?: JsonSchema[];
};

// The service supports only part of JSON Schema. What is dropped here is still checked by zod.
function toSupportedSchema(node: JsonSchema): JsonSchema {
  if (node.anyOf) {
    // z.toJSONSchema writes a nullable fact as "one of this or null".
    const value = node.anyOf.find((option) => option.type !== 'null') as JsonSchema;
    return { ...toSupportedSchema(value), type: [value.type as string, 'null'] };
  }
  const { type, properties, required, items, enum: values, description, minItems, minimum, maximum } = node;
  const supported: JsonSchema = {
    type,
    properties:
      properties &&
      Object.fromEntries(Object.entries(properties).map(([name, child]) => [name, toSupportedSchema(child)])),
    required,
    items: items && toSupportedSchema(items),
    enum: values,
    description,
    minItems,
    minimum,
    maximum,
  };
  return Object.fromEntries(Object.entries(supported).filter(([, value]) => value !== undefined));
}

export const responseSchema = toSupportedSchema(z.toJSONSchema(factsSchema) as JsonSchema);

type ResponseBody = {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
} | null;

// The facts in a response body, or undefined when the answer cannot be used.
function readFacts(body: string): Facts | undefined {
  try {
    const candidate = (JSON.parse(body) as ResponseBody)?.candidates?.[0];
    if (candidate?.finishReason !== 'STOP') return undefined;
    const text = candidate.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
    return factsSchema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined; // not JSON
  }
}

export type ReaderOptions = {
  apiKey: string;
  // Where answers are saved; without it nothing is saved or reused.
  cacheFolder?: string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  wait?: (milliseconds: number) => Promise<unknown>;
};

export type Reader = (description: string, document: Uint8Array, documentHash: string) => Promise<Reading>;

export function createReader({
  apiKey,
  cacheFolder,
  fetch = globalThis.fetch,
  now = Date.now,
  wait = sleep,
}: ReaderOptions): Reader {
  let lastStart: number | undefined;
  let failedClaimsInARow = 0;

  // One request, paced and with a time limit that also covers reading the response.
  async function send(body: string) {
    const remaining = lastStart === undefined ? 0 : lastStart + MIN_GAP_MS - now();
    if (remaining > 0) await wait(remaining);
    lastStart = now();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body,
        signal: controller.signal,
      });
      return { response, text: await response.text() };
    } finally {
      clearTimeout(timer);
    }
  }

  // Sends the request until there is a usable answer or no reason to try again.
  async function ask(body: string): Promise<Reading> {
    let retries = 0;
    let unusableAnswers = 0;
    for (;;) {
      // A network error or a timeout leaves this empty.
      const sent = await send(body).catch(() => undefined);
      let askedMs = 0;
      if (sent) {
        const { response, text } = sent;
        if (isKeyRefused(response.status, text)) throw new KeyRefusedError();
        if (response.ok) {
          failedClaimsInARow = 0;
          const facts = readFacts(text);
          if (facts) return { ok: true, facts };
          unusableAnswers += 1;
          // An answer that cannot be used is requested once more.
          if (unusableAnswers === 2) return { ok: false, reason: 'the AI answer was not usable' };
          continue;
        }
        if (!TEMPORARY_STATUSES.includes(response.status)) {
          failedClaimsInARow = 0;
          return { ok: false, reason: 'the AI service rejected the request' };
        }
        askedMs = askedWaitMs(response.headers, text, now());
      }

      const usualMs = RETRY_WAITS_MS[retries];
      if (usualMs === undefined) {
        failedClaimsInARow += 1;
        return { ok: false, reason: 'the AI service stayed unavailable' };
      }
      retries += 1;
      await wait(Math.max(usualMs, askedMs));
    }
  }

  async function askService(description: string, document: Uint8Array): Promise<Reading> {
    if (failedClaimsInARow >= MAX_FAILED_CLAIMS_IN_A_ROW) {
      return { ok: false, reason: 'the AI service was not called because it stayed unavailable' };
    }
    const body = JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: 'application/pdf', data: Buffer.from(document).toString('base64') } },
            { text: buildPrompt(description) },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseJsonSchema: responseSchema,
      },
    });
    return ask(body);
  }

  return async (description, document, documentHash) => {
    if (cacheFolder === undefined) return askService(description, document);
    const prompt = buildPrompt(description);
    const key = cacheKey({ documentHash, description, prompt, schema: responseSchema, model: MODEL });
    const saved = loadFacts(cacheFolder, key);
    if (saved) return { ok: true, facts: saved };

    const reading = await askService(description, document);
    if (reading.ok) saveFacts(cacheFolder, key, reading.facts);
    return reading;
  };
}
