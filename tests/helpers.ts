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
