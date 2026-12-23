// The extract stage: asks the model for the facts of one claim's document.

import { z } from 'zod';
import { factsSchema } from './facts.ts';
import type { Facts } from './facts.ts';
import type { Reading } from './policy.ts';
import { buildPrompt } from './prompt.ts';

export const MODEL = 'gemini-flash-lite-latest';

const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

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
  fetch?: typeof globalThis.fetch;
};

export type Reader = (description: string, document: Uint8Array, documentHash: string) => Promise<Reading>;

export function createReader({ apiKey, fetch = globalThis.fetch }: ReaderOptions): Reader {
  return async (description, document) => {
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

    // An answer that cannot be used is requested once more.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body,
      });
      if (!response.ok) return { ok: false, reason: 'the AI service rejected the request' };
      const facts = readFacts(await response.text());
      if (facts) return { ok: true, facts };
    }
    return { ok: false, reason: 'the AI answer was not usable' };
  };
}
