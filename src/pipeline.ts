// Connects the stages for one project folder (PRD §4.1). It holds no rules.

import { join } from 'node:path';
import { findDuplicates } from './duplicates.ts';
import type { Reader } from './gemini.ts';
import { loadClaims, loadDocument, loadPolicy, loadRates } from './input.ts';
import { decide } from './policy.ts';
import type { Reading, Result } from './policy.ts';

export async function runPipeline(
  folder: string,
  read: Reader,
  report: (line: string) => void,
): Promise<Result[]> {
  const claims = loadClaims(join(folder, 'claims.csv'));
  const policy = loadPolicy(join(folder, 'policy.json'));
  const rates = loadRates(join(folder, 'rates.json'));
  const loaded = claims.map((claim) => ({ claim, file: loadDocument(join(folder, 'documents', claim.document)) }));

  // All documents are read before any decision, because a later one can make an earlier one a duplicate.
  const documents: { id: string; hash?: string; reading: Reading }[] = [];
  for (const [index, { claim, file }] of loaded.entries()) {
    report(`Reading ${index + 1}/${claims.length}: ${claim.document}`);
    const reading: Reading = file.ok
      ? await read(claim.description, file.bytes, file.hash)
      : { ok: false, reason: file.reason };
    documents.push({ id: claim.id, hash: file.hash, reading });
  }

  const duplicates = findDuplicates(
    documents.map(({ id, hash, reading }) => ({ id, hash, facts: reading.ok ? reading.facts : undefined })),
  );

  return claims.map((claim, index) => {
    const { reading } = documents[index]!;
    const result = decide(claim, reading, duplicates.get(claim.id) ?? [], policy, rates);
    report(`${index + 1}/${claims.length}  claim ${claim.id}  ${result.decision}`);
    return result;
  });
}
