### Task 2 — Policy

#### Overview

Turns a claim and the facts of its document into a category, an amount, a decision and a
reasoning text. Pure code with no model, no files and no clock.

**The rules for this feature live in PRD §5** (and Tech §3, Tech §4). This file is only the plan —
read the rules from those sections, never from this Overview.

**Depends on:** Task 1 · **Blocks:** Tasks 4, 5

---

#### 2.1 — Pipeline-policy: Category and EUR amount

Rules: PRD §5.1 (categories, largest total, ties), PRD §5.2 (conversion, rounding), Tech §4 (the facts)
Not in scope: the decision.
Docs to update: Tech §2
Verify: `node --test tests/amounts.test.ts`

- [x] One schema describes the facts from Tech §4 and gives the TypeScript type; Task 3 reuses it.
- [x] The category is the one with the largest total amount, not the one with the most lines.
- [x] On a tie, the category that appears first on the document wins.
- [x] A credit note with one negative line gets that line's category.
- [x] An EUR amount is unchanged; another currency uses the printed rate, then the rates file.
- [x] A currency without a rate makes the facts unusable.
- [x] Halves round away from zero for positive and negative amounts, with no floating-point error
      (`1.005` becomes `1.01`).
- Commit (red): `test(policy): red for category and EUR amount`
- Commit (green): `feat(policy): category and EUR amount`

---

#### 2.2 — Pipeline-policy: Decision steps

Rules: PRD §4.3 (unusable facts), PRD §5.3 (order), PRD §5.4 (duplicates, credit notes), PRD §5.5 (broken rules), PRD §5.6 (large purchases), PRD §5.7 (doubts)
Not in scope: the wording of the reasoning.
Docs to update: Tech §2
Verify: `node --test tests/decision.test.ts`

- [x] The six steps run in the order of PRD §5.3; tests cover a duplicate that also breaks a
      rule, and a personal purchase over the large purchase limit.
- [x] Unusable facts give category `other`, the claimed amount and `MANUAL_REVIEW`. Line items
      that do not add up to the total, and accommodation without nights, count as unusable.
- [x] Duplicates are found by file hash, and by seller, number, date and total when the files
      differ; letter case and extra spaces do not matter. Every copy knows the other claim ids.
- [x] A document that could not be read can still be a duplicate by file hash, and an empty
      document number never makes two documents equal.
- [x] Every rule in the PRD §5.5 table has a test that breaks it, and every limit has a test at
      the limit (passes) and one cent above it (broken).
- [x] A client meal without a client name uses the ordinary limit.
- [x] Public transport without a purpose is approved, but a wrong amount still rejects it.
- [x] On a mixed document each limit sees only its own category: a 140 EUR hotel invoice with a
      110 EUR room, a 20 EUR dinner and 10 EUR parking is approved.
- [x] Equipment, software and services lines are added together for the large purchase limit.
- [x] A taxi at 22:00 and at 05:59 is a doubt; at 21:59 and at 06:00 it is not.
- [x] Text aimed at the AI, and a description that does not match a work purchase, are doubts.
- [x] All broken rules are reported, not only the first.
- Commit (red): `test(policy): red for the decision steps`
- Commit (green): `feat(policy): decision steps`

---

#### 2.3 — Pipeline-policy: Reasoning text

Rules: PRD §5.8 (content and length)
Not in scope: changing any decision.
Docs to update: Tech §2
Verify: `node --test tests/reasoning.test.ts`

- [x] Every result has one or two English sentences that name the amounts, limits and items
      behind the decision, with amounts as `22.00 EUR`.
- [x] `REJECTED` names every broken rule.
- [x] `MANUAL_REVIEW` says what the reviewer should check; duplicates list the other claim ids.
- [x] `APPROVED` says why the claim passes, for example the limit it is within.
- [x] No text contains `undefined`, `null`, `NaN` or a line break.
- [x] The text names only the categories on the document, the purchased items, the reason a taxi passes, and the description that lacks a purpose.
- [x] A personal purchase that differs from the claim says what the claim described, and item lists stay readable when names contain commas.
- [x] An approval also explains the amount of lines that have no limit.
- Commit (red): `test(policy): red for the reasoning text`
- Commit (green): `feat(policy): reasoning text`
