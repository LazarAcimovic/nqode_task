// The policy stage: turns a claim and its facts into a result. Pure: no files, network or clock.

import { documentCategory, numberToCents, sumCents, toEurCents } from './amounts.ts';
import type { Category, Facts, LineItem } from './facts.ts';
import type { Claim, Policy, Rates } from './input.ts';

// What the model read from the claim's document, or why there is nothing to read.
export type Reading = { ok: true; facts: Facts } | { ok: false; reason: string };

export type Decision = 'APPROVED' | 'REJECTED' | 'MANUAL_REVIEW';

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
      // Set when the document is in another currency.
      converted: { currency: string; totalCents: number; tolerancePercent: number } | null;
    }
  | { kind: 'alcohol'; items: string[] }
  | { kind: 'personal'; items: string[] }
  | { kind: 'noPurpose'; taxi: boolean }
  | { kind: 'mealOverLimit'; amountCents: number; limitCents: number; client: string | null }
  | { kind: 'accommodationOverLimit'; amountCents: number; nights: number; limitPerNightCents: number }
  | { kind: 'largePurchase'; amountCents: number; limitCents: number }
  | { kind: 'nightTaxi'; time: string; from: string; until: string }
  | { kind: 'mismatch' }
  | { kind: 'aiText' };

export type Verdict = {
  id: string;
  category: Category;
  amountCents: number;
  decision: Decision;
  reasons: Reason[];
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

// Step 3: every rule in the table of PRD §5.5 that the claim breaks.
function findBrokenRules(claim: Claim, facts: Facts, money: Money, policy: Policy): Reason[] {
  const broken: Reason[] = [];
  const { totalCents } = money;

  const difference = Math.abs(claim.amountCents - totalCents);
  const isConverted = facts.currency !== 'EUR';
  const tolerance = isConverted ? policy.conversionTolerancePercent : 0;
  if (difference * 100 > totalCents * tolerance) {
    broken.push({
      kind: 'wrongAmount',
      claimedCents: claim.amountCents,
      documentCents: totalCents,
      converted: isConverted
        ? { currency: facts.currency, totalCents: numberToCents(facts.total), tolerancePercent: tolerance }
        : null,
    });
  }

  const alcohol = facts.items.filter((line) => line.isAlcohol);
  if (alcohol.length > 0) broken.push({ kind: 'alcohol', items: descriptions(alcohol) });

  const personal = facts.items.filter((line) => line.isPersonal);
  if (personal.length > 0) broken.push({ kind: 'personal', items: descriptions(personal) });

  if (!facts.purposeIsClear && facts.transportKind !== 'public') {
    broken.push({ kind: 'noPurpose', taxi: facts.transportKind === 'taxi' });
  }

  const client = facts.clientName?.trim() || null;
  const mealCents = money.inCategories('meal');
  const mealLimit = client ? policy.clientMealLimitCents : policy.mealLimitCents;
  if (mealCents > mealLimit) {
    broken.push({ kind: 'mealOverLimit', amountCents: mealCents, limitCents: mealLimit, client });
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
  if (!facts.descriptionMatches) doubts.push({ kind: 'mismatch' });
  if (facts.textAimedAtAi?.trim()) doubts.push({ kind: 'aiText' });
  return doubts;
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
  });

  const isCreditNote = facts.documentType === 'credit_note' || money.totalCents < 0;
  const creditNote: Reason[] = isCreditNote ? [{ kind: 'creditNote', amountCents: money.totalCents }] : [];
  if (duplicate.length > 0 || isCreditNote) return verdict('MANUAL_REVIEW', [...duplicate, ...creditNote]);

  const broken = findBrokenRules(claim, facts, money, policy);
  if (broken.length > 0) return verdict('REJECTED', broken);

  const purchaseCents = money.inCategories('equipment', 'software', 'services');
  if (purchaseCents > policy.largePurchaseLimitCents) {
    return verdict('MANUAL_REVIEW', [
      { kind: 'largePurchase', amountCents: purchaseCents, limitCents: policy.largePurchaseLimitCents },
    ]);
  }

  const doubts = findDoubts(facts, policy);
  return doubts.length > 0 ? verdict('MANUAL_REVIEW', doubts) : verdict('APPROVED', []);
}
