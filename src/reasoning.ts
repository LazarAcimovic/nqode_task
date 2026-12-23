// Writes the explanation a reviewer reads, from the data behind a verdict (PRD §5.8).

import { formatCents } from './money.ts';
import type { Passed, Reason, Verdict } from './policy.ts';

const eur = (cents: number) => `${formatCents(cents)} EUR`;

// Text read from a document may hold line breaks.
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const uncapitalize = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const list = (parts: string[]) =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
const named = (items: string[]) => items.map((item) => oneLine(item) || 'unnamed item').join('; ');
const nightCount = (nights: number) => (nights === 1 ? '1 night' : `${nights} nights`);
const meal = (client: string | null) => (client ? `the meal with ${oneLine(client)}` : 'the meal');

function missingPurpose({ taxi, description }: Extract<Reason, { kind: 'noPurpose' }>): string {
  const text = oneLine(description);
  if (!text) return 'the claim has no description of what the expense was for';
  const lack = taxi ? 'show that the taxi ride was for business' : 'say what the expense was for';
  return `the description "${text}" does not ${lack}`;
}

// What was found. `amountCents` is the amount of the result.
function finding(reason: Reason, amountCents: number): string {
  const claimedShown = `so the claimed ${eur(amountCents)} is shown`;
  switch (reason.kind) {
    case 'unreadable':
      return `the document could not be read (${oneLine(reason.detail).replace(/[.!?]+$/, '')}), ${claimedShown}`;
    case 'itemsDoNotAddUp': {
      const inCurrency = (cents: number) => `${formatCents(cents)} ${reason.currency}`;
      return `the document lines add up to ${inCurrency(reason.itemsCents)} but the total is ${inCurrency(reason.totalCents)}, ${claimedShown}`;
    }
    case 'noNights':
      return `the document does not show the number of nights, ${claimedShown}`;
    case 'noRate':
      return `there is no exchange rate for ${reason.currency}, ${claimedShown}`;
    case 'duplicate':
      return `same document as ${reason.claimIds.length === 1 ? 'claim' : 'claims'} ${list(reason.claimIds)}`;
    case 'creditNote':
      return `the document is a credit note for ${eur(reason.amountCents)}`;
    case 'wrongAmount': {
      const { converted, claimedCents, documentCents } = reason;
      if (!converted) return `claimed ${eur(claimedCents)}, but the document shows ${eur(documentCents)}`;
      const original = `${formatCents(converted.totalCents)} ${converted.currency}`;
      return `claimed ${eur(claimedCents)}, but the document total of ${original} is ${eur(documentCents)}, more than ${converted.tolerancePercent}% apart`;
    }
    case 'alcohol':
      return `the document includes alcohol (${named(reason.items)})`;
    case 'personal': {
      const found = `the document includes personal items (${named(reason.items)})`;
      const claimed = oneLine(reason.claimed ?? '');
      return claimed ? `${found}, but the claim says "${claimed}"` : found;
    }
    case 'noPurpose':
      return missingPurpose(reason);
    case 'mealOverLimit':
      return `${meal(reason.client)} of ${eur(reason.amountCents)} is over the ${eur(reason.limitCents)} limit`;
    case 'accommodationOverLimit':
      return `accommodation of ${eur(reason.amountCents)} for ${nightCount(reason.nights)} is over the limit of ${eur(reason.limitPerNightCents)} per night`;
    case 'largePurchase':
      return `the cost of ${list(reason.categories)} (${named(reason.items)}) is ${eur(reason.amountCents)}, over the ${eur(reason.limitCents)} limit`;
    case 'nightTaxi':
      return `the taxi ride of ${eur(amountCents)} started at ${reason.time}, between ${reason.from} and ${reason.until}`;
    case 'mismatch':
      return `the document shows something else than the claim describes (${named(reason.items)})`;
    case 'aiText':
      return 'the document contains text that tries to instruct the AI model';
  }
}

// What the reviewer should do about a finding. A broken rule needs no review.
function action(reason: Reason): string | undefined {
  switch (reason.kind) {
    case 'unreadable':
    case 'itemsDoNotAddUp':
    case 'noNights':
    case 'noRate':
      return 'Check the document by hand';
    case 'duplicate':
      return 'Check which claim should be paid';
    case 'creditNote':
      return 'Check which payment it returns';
    case 'largePurchase':
      return 'Check that this purchase was needed and approved in advance';
    case 'nightTaxi':
      return 'Confirm with the employee which business trip this was';
    case 'mismatch':
      return 'Ask the employee why the two differ';
    case 'aiText':
      return 'Check that the document is genuine';
    default:
      return undefined;
  }
}

function passedCheck(check: Passed): string {
  switch (check.kind) {
    case 'meal':
      return `${meal(check.client)} of ${eur(check.amountCents)} is within the ${eur(check.limitCents)} limit`;
    case 'accommodation':
      return `accommodation of ${eur(check.amountCents)} for ${nightCount(check.nights)} is within the limit of ${eur(check.limitPerNightCents)} per night`;
    case 'purchase':
      return `the cost of ${list(check.categories)} is ${eur(check.amountCents)}, within the ${eur(check.limitCents)} limit`;
    case 'noLimit':
      return `the policy sets no limit for ${named(check.items)} (${eur(check.amountCents)})`;
    case 'publicTransport':
      return 'no business purpose is needed for public transport';
    case 'taxi':
      return 'the taxi ride has a business purpose';
  }
}

function approval({ claimedCents, amountCents, converted, passed }: Verdict): string {
  const match = converted
    ? `the claimed ${eur(claimedCents)} is within ${converted.tolerancePercent}% of the document total of ${formatCents(converted.totalCents)} ${converted.currency}, which is ${eur(amountCents)}`
    : `the claim of ${eur(claimedCents)} matches the document`;
  const checks = passed.map(passedCheck).join('; ');
  return checks ? `Approved: ${match}. ${capitalize(checks)}.` : `Approved: ${match}.`;
}

export function writeReasoning(verdict: Verdict): string {
  if (verdict.decision === 'APPROVED') return approval(verdict);

  const findings = verdict.reasons.map((reason) => finding(reason, verdict.amountCents)).join('; ');
  if (verdict.decision === 'REJECTED') return `Rejected: ${findings}.`;

  const actions = [...new Set(verdict.reasons.map(action).filter((text) => text !== undefined))];
  const request = list(actions.map((text, index) => (index === 0 ? text : uncapitalize(text))));
  return `${capitalize(findings)}. ${request}.`;
}
