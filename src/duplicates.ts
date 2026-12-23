// Finds claims that carry the same document (PRD §5.4).

import { numberToCents } from './amounts.ts';
import type { Facts } from './facts.ts';

export type ClaimDocument = { id: string; hash?: string; facts?: Facts };

const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

// The marks a document can be recognised by: its file, and what is printed on it.
function marks({ hash, facts }: ClaimDocument): string[] {
  const found: string[] = [];
  if (hash) found.push(`file ${hash}`);
  if (facts && normalize(facts.documentNumber) !== '') {
    const printed = [
      normalize(facts.seller),
      normalize(facts.documentNumber),
      facts.date,
      numberToCents(facts.total),
    ];
    found.push(`printed ${JSON.stringify(printed)}`);
  }
  return found;
}

// For each claim id, the other claim ids with the same document, in the order given.
export function findDuplicates(documents: ClaimDocument[]): Map<string, string[]> {
  const entries = documents.map((document) => ({ id: document.id, marks: marks(document) }));

  return new Map(
    entries.map((start) => {
      // A copy found by its file can lead to a further copy found by its contents.
      const group = new Set([start]);
      const known = new Set(start.marks);
      for (let size = 0; size !== group.size; ) {
        size = group.size;
        for (const entry of entries) {
          if (group.has(entry) || !entry.marks.some((mark) => known.has(mark))) continue;
          group.add(entry);
          for (const mark of entry.marks) known.add(mark);
        }
      }
      const others = entries.filter((entry) => entry !== start && group.has(entry));
      return [start.id, others.map((entry) => entry.id)];
    }),
  );
}
