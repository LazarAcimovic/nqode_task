// Saved model answers, one JSON file each (PRD §4.4). Failures are never saved.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { factsSchema } from './facts.ts';
import type { Facts } from './facts.ts';

// Everything an answer depends on.
export type KeyParts = {
  documentHash: string;
  description: string;
  prompt: string;
  schema: object;
  model: string;
};

export function cacheKey({ documentHash, description, prompt, schema, model }: KeyParts): string {
  const text = JSON.stringify([documentHash, description, prompt, schema, model]);
  return createHash('sha256').update(text).digest('hex');
}

const file = (folder: string, key: string) => join(folder, `${key}.json`);

// A missing or damaged file gives nothing, so the answer is requested again.
export function loadFacts(folder: string, key: string): Facts | undefined {
  try {
    return factsSchema.safeParse(JSON.parse(readFileSync(file(folder, key), 'utf8'))).data;
  } catch {
    return undefined;
  }
}

export function saveFacts(folder: string, key: string, facts: Facts): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(file(folder, key), JSON.stringify(facts, null, 2));
}
