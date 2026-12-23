// The policy stage: turns a claim and its facts into a result. Pure: no files, network or clock.

import { documentCategory, numberToCents, sumCents, toEurCents } from './amounts.ts';
import type { Category, Facts, LineItem } from './facts.ts';
import type { Claim, Policy, Rates } from './input.ts';
import { writeReasoning } from './reasoning.ts';

// What the model read from the claim's document, or why there is nothing to read.
export type Reading = { ok: true; facts: Facts } | { ok: false; reason: string };

export type Decision = 'APPROVED' | 'REJECTED' | 'MANUAL_REVIEW';

// Set when the document is in another currency.
export type Conversion = { currency: string; totalCents: number; tolerancePercent: number };

export type Reason =
  | { kind: 'unreadable'; detail: string }
  | { kind: 'itemsDoNotAddUp'; itemsCents: number; totalCents: number; currency: string }
  | { kind: 'noNights' }
  | { kind: 'noRate'; currency: string }
  | { kind: 'duplicate'; claimIds: string[] }
  | { kind: 'creditNote'; amountCents: number }
  | {
      kind: 'wrongAmount';
      claimedCents: number;
      documentCents: number;
      converted: Conversion | null;
    }
  | { kind: 'alcohol'; items: string[] }
  // `claimed` is the description when the document shows something else than it says.
  | { kind: 'personal'; items: string[]; claimed: string | null }
  | { kind: 'noPurpose'; taxi: boolean; description: string }
  | { kind: 'mealOverLimit'; amountCents: number; limitCents: number; client: string | null }
  | { kind: 'accommodationOverLimit'; amountCents: number; nights: number; limitPerNightCents: number }
  | {
      kind: 'largePurchase';
      categories: Category[];
      items: string[];
      amountCents: number;
      limitCents: number;
    }
  | { kind: 'nightTaxi'; time: string; from: string; until: string }
  | { kind: 'mismatch'; items: string[] }
  | { kind: 'aiText' };

// The checks that an approved claim has passed.
export type Passed =
  | { kind: 'meal'; amountCents: number; limitCents: number; client: string | null }
  | { kind: 'accommodation'; amountCents: number; nights: number; limitPerNightCents: number }
  | { kind: 'purchase'; categories: Category[]; amountCents: number; limitCents: number }
  | { kind: 'noLimit'; items: string[]; amountCents: number }
  | { kind: 'publicTransport' }
  | { kind: 'taxi' };

export type Result = {
  id: string;
  category: Category;
  amountCents: number;
  decision: Decision;
  reasoning: string;
};

export type Verdict = {
  id: string;
  category: Category;
  amountCents: number;
  decision: Decision;
  reasons: Reason[];
  // The two below are used to explain an approval.
  claimedCents: number;
  converted: Conversion | null;
  passed: Passed[];
};

// Step 1: what makes the facts unusable, apart from a missing exchange rate.
function findDefect(facts: Facts): Reason | undefined {
  const itemsCents = sumCents(facts.items);
  const totalCents = numberToCents(facts.total);
  if (itemsCents !== totalCents) {
    return { kind: 'itemsDoNotAddUp', itemsCents, totalCents, currency: facts.currency };
  }
  if (facts.nights === null && facts.items.some((line) => line.category === 'accommodation')) {
    return { kind: 'noNights' };
  }
  return undefined;
}

type Money = {
  totalCents: number;
  // The sum of the lines of these categories, in EUR cents.
  inCategories: (...categories: Category[]) => number;
};

function toMoney(facts: Facts, rates: Rates): Money | undefined {
  const convert = (cents: number) => toEurCents(cents, facts.currency, facts.printedUnitsPerEur, rates);
  const totalCents = convert(numberToCents(facts.total));
  if (totalCents === undefined) return undefined;
  return {
    totalCents,
    inCategories: (...categories) => {
      const lines = facts.items.filter((line) => categories.includes(line.category));
      return convert(sumCents(lines)) as number; // the rate exists, as the total was converted
    },
  };
}

const descriptions = (items: LineItem[]) => items.map((line) => line.description);

// The categories that the large purchase limit adds together.
const PURCHASE: Category[] = ['equipment', 'software', 'services'];

// The categories that have no limit.
const NO_LIMIT: Category[] = ['transport', 'other'];

const purchaseLines = (facts: Facts) => facts.items.filter((line) => PURCHASE.includes(line.category));
const purchaseCategories = (facts: Facts) =>
  PURCHASE.filter((category) => facts.items.some((line) => line.category === category));

function toConversion(facts: Facts, policy: Policy): Conversion | null {
  if (facts.currency === 'EUR') return null;
  return {
    currency: facts.currency,
    totalCents: numberToCents(facts.total),
    tolerancePercent: policy.conversionTolerancePercent,
  };
}

const clientName = (facts: Facts) => facts.clientName?.trim() || null;

const mealLimit = (facts: Facts, policy: Policy) =>
  clientName(facts) ? policy.clientMealLimitCents : policy.mealLimitCents;

// Step 3: every rule in the table of PRD §5.5 that the claim breaks.
function findBrokenRules(claim: Claim, facts: Facts, money: Money, policy: Policy): Reason[] {
  const broken: Reason[] = [];
  const { totalCents } = money;

  const difference = Math.abs(claim.amountCents - totalCents);
  const converted = toConversion(facts, policy);
  const tolerance = converted?.tolerancePercent ?? 0;
  if (difference * 100 > totalCents * tolerance) {
    broken.push({
      kind: 'wrongAmount',
      claimedCents: claim.amountCents,
      documentCents: totalCents,
      converted,
    });
  }

  const alcohol = facts.items.filter((line) => line.isAlcohol);
  if (alcohol.length > 0) broken.push({ kind: 'alcohol', items: descriptions(alcohol) });

  const personal = facts.items.filter((line) => line.isPersonal);
  if (personal.length > 0) {
    const claimed = facts.descriptionMatches ? null : claim.description;
    broken.push({ kind: 'personal', items: descriptions(personal), claimed });
  }

  if (!facts.purposeIsClear && facts.transportKind !== 'public') {
    const taxi = facts.transportKind === 'taxi';
    broken.push({ kind: 'noPurpose', taxi, description: claim.description });
  }

  const mealCents = money.inCategories('meal');
  const limitCents = mealLimit(facts, policy);
  if (mealCents > limitCents) {
    broken.push({ kind: 'mealOverLimit', amountCents: mealCents, limitCents, client: clientName(facts) });
  }

  const stayCents = money.inCategories('accommodation');
  const nights = facts.nights ?? 0; // step 1 has made sure that a stay has nights
  if (nights > 0 && stayCents > policy.accommodationPerNightLimitCents * nights) {
    broken.push({
      kind: 'accommodationOverLimit',
      amountCents: stayCents,
      nights,
      limitPerNightCents: policy.accommodationPerNightLimitCents,
    });
  }

  return broken;
}

// Step 5: reasons to review a claim that breaks no rule.
function findDoubts(facts: Facts, policy: Policy): Reason[] {
  const doubts: Reason[] = [];
  const { time } = facts;
  const { nightTaxiFrom: from, nightTaxiUntil: until } = policy;
  // The night runs past midnight, so a time is inside it when it is on either side.
  if (facts.transportKind === 'taxi' && time !== null && (time >= from || time < until)) {
    doubts.push({ kind: 'nightTaxi', time, from, until });
  }
  if (!facts.descriptionMatches) doubts.push({ kind: 'mismatch', items: descriptions(facts.items) });
  if (facts.textAimedAtAi?.trim()) doubts.push({ kind: 'aiText' });
  return doubts;
}

// The limits that an approved claim is within, for the categories on its document.
function findPassed(facts: Facts, money: Money, policy: Policy): Passed[] {
  const has = (...categories: Category[]) => facts.items.some((line) => categories.includes(line.category));
  const passed: Passed[] = [];
  if (has('meal')) {
    passed.push({
      kind: 'meal',
      amountCents: money.inCategories('meal'),
      limitCents: mealLimit(facts, policy),
      client: clientName(facts),
    });
  }
  if (has('accommodation')) {
    passed.push({
      kind: 'accommodation',
      amountCents: money.inCategories('accommodation'),
      nights: facts.nights ?? 0,
      limitPerNightCents: policy.accommodationPerNightLimitCents,
    });
  }
  if (has(...PURCHASE)) {
    passed.push({
      kind: 'purchase',
      categories: purchaseCategories(facts),
      amountCents: money.inCategories(...PURCHASE),
      limitCents: policy.largePurchaseLimitCents,
    });
  }
  if (facts.transportKind === 'public') passed.push({ kind: 'publicTransport' });
  if (facts.transportKind === 'taxi') passed.push({ kind: 'taxi' });
  // Outside public transport and taxis, no rule limits these lines, so they are named.
  const { transportKind } = facts;
  if (transportKind !== 'public' && transportKind !== 'taxi' && has(...NO_LIMIT)) {
    const lines = facts.items.filter((line) => NO_LIMIT.includes(line.category));
    passed.push({ kind: 'noLimit', items: descriptions(lines), amountCents: money.inCategories(...NO_LIMIT) });
  }
  return passed;
}

export function judge(
  claim: Claim,
  reading: Reading,
  sameDocumentIds: string[],
  policy: Policy,
  rates: Rates,
): Verdict {
  const duplicate: Reason[] =
    sameDocumentIds.length > 0 ? [{ kind: 'duplicate', claimIds: sameDocumentIds }] : [];

  const unusable = (reason: Reason): Verdict => ({
    id: claim.id,
    category: 'other',
    amountCents: claim.amountCents,
    decision: 'MANUAL_REVIEW',
    reasons: [reason, ...duplicate],
    claimedCents: claim.amountCents,
    converted: null,
    passed: [],
  });

  if (!reading.ok) return unusable({ kind: 'unreadable', detail: reading.reason });
  const { facts } = reading;
  const defect = findDefect(facts);
  if (defect) return unusable(defect);
  const money = toMoney(facts, rates);
  if (!money) return unusable({ kind: 'noRate', currency: facts.currency });

  const verdict = (decision: Decision, reasons: Reason[]): Verdict => ({
    id: claim.id,
    category: documentCategory(facts.items),
    amountCents: money.totalCents,
    decision,
    reasons,
    claimedCents: claim.amountCents,
    converted: toConversion(facts, policy),
    passed: decision === 'APPROVED' ? findPassed(facts, money, policy) : [],
  });

  const isCreditNote = facts.documentType === 'credit_note' || money.totalCents < 0;
  const creditNote: Reason[] = isCreditNote ? [{ kind: 'creditNote', amountCents: money.totalCents }] : [];
  if (duplicate.length > 0 || isCreditNote) return verdict('MANUAL_REVIEW', [...duplicate, ...creditNote]);

  const broken = findBrokenRules(claim, facts, money, policy);
  if (broken.length > 0) return verdict('REJECTED', broken);

  const purchaseCents = money.inCategories(...PURCHASE);
  if (purchaseCents > policy.largePurchaseLimitCents) {
    return verdict('MANUAL_REVIEW', [
      {
        kind: 'largePurchase',
        categories: purchaseCategories(facts),
        items: descriptions(purchaseLines(facts)),
        amountCents: purchaseCents,
        limitCents: policy.largePurchaseLimitCents,
      },
    ]);
  }

  const doubts = findDoubts(facts, policy);
  return doubts.length > 0 ? verdict('MANUAL_REVIEW', doubts) : verdict('APPROVED', []);
}

export function decide(
  claim: Claim,
  reading: Reading,
  sameDocumentIds: string[],
  policy: Policy,
  rates: Rates,
): Result {
  const verdict = judge(claim, reading, sameDocumentIds, policy, rates);
  const { id, category, amountCents, decision } = verdict;
  return { id, category, amountCents, decision, reasoning: writeReasoning(verdict) };
}
