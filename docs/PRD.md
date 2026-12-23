# Product requirements

> What the pipeline must do. This file owns every rule, number and status string.
> Code structure lives in `docs/Tech.md`; the reasons behind the rules live in `docs/Decisions.md`.

## Section index

> Agents: do not Read this file whole. `grep -n "^## " docs/PRD.md` for live line numbers,
> then Read with `offset`/`limit`. This index carries **no** line numbers on purpose.

| Section | Title |
|---|---|
| 1 | One-line summary |
| 2 | Actors |
| 3 | Domain model |
| 4 | Flows |
| 5 | Decision rules |
| 6 | Output file |
| 7 | Request limits and waiting |
| 8 | Security |
| 9 | Implementation tasks |
| 10 | Out of scope |

## 1. One-line summary

A command-line program reads employee expense claims and their PDF documents, and writes a
category, an amount in EUR, a decision and a short explanation for each claim to `results.csv`.

## 2. Actors

- **Operator**: runs the program from a terminal and sets the API key. The only user.
- **Reviewer**: reads `results.csv` and handles the claims marked for manual review. Does not
  use the program.
- **Employee**: submitted the claim. Appears only as data.

There are no accounts or permissions (per D-028).

## 3. Domain model

- **Claim**: one row of `claims.csv`, with the columns `id`, `employee`, `submitted_date`,
  `amount_eur`, `description` and `document`. No rule uses `submitted_date`. Amounts may come
  with or without trailing zeros (`22` and `22.00` are equal).
- **Document**: the PDF named in the claim's `document` column.
- **Line item**: one row on a document, with its own amount and category.
- **Facts**: what the AI model read from one document and its claim description.
- **Result**: one row of `results.csv`. Every claim gets exactly one result.

## 4. Flows

### 4.1 Normal run

1. Load the API key, `claims.csv`, the policy limits and the PDF documents.
2. Find documents that are identical files.
3. For each claim, send its PDF and description to the AI model and receive the facts.
4. Compare the facts of all documents to find duplicates that are not identical files.
5. Apply §5 to each claim.
6. Write all results to `results.csv` in the order of `claims.csv`, replacing the old file.

The program prints progress for each claim and a final count per decision.

### 4.2 The model call fails

- **Temporary error** (HTTP 429, 500, 503, a network error or a timeout): wait and retry as
  defined in §7.
- **Still failing after the last retry**: that claim follows §4.3 and the run continues.
- **Key missing or refused**: stop with a clear message and leave `results.csv` untouched. A
  missing key is reported before any request is sent.
- **The service is down**: after 3 claims in a row run out of retries, stop calling the model.
  The remaining claims follow §4.3 (per D-019).

### 4.3 A document cannot be read

This covers a missing or damaged PDF, a failed model call, and an answer that is still invalid
after one repeated request. The result is `MANUAL_REVIEW`, category `other`, and the claimed
amount, because no document amount is available. The reasoning says so (per D-017).

### 4.4 Interrupted or repeated run

A valid model answer is saved as soon as it arrives. The next run reuses it if the document, the
claim description, the prompt and the model are all unchanged. Failures are never saved.

### 4.5 Regression check

A separate command compares `results.csv` with a hand-checked set of expected results. It
compares category, amount and decision, prints every difference, and fails if there is one. It
does not compare the reasoning text (per D-015).

## 5. Decision rules

### 5.1 Category

Each line item gets one category from this list:

| Category | Meaning |
|---|---|
| `meal` | Food and drinks |
| `transport` | Moving people: public transport, taxi, parking |
| `accommodation` | Overnight stay |
| `equipment` | A physical item for work, such as a laptop or a monitor |
| `software` | A program, subscription or digital license |
| `services` | Work done for the company, a course, or a rented room or workspace |
| `other` | Anything else, or an item that cannot be identified |

The document's category is the one with the largest total amount. If two are equal, the one that
appears first on the document wins (per D-024).

The item decides the category, not the seller: a meeting room rented from a hotel is `services`.

### 5.2 Amount and currency

- The amount is the document's total, not the claimed amount (per D-017).
- A document in another currency is converted with the rate printed on it. If there is none, the
  rates file in the repository is used. If the currency is not there either, §4.3 applies
  (per D-005).
- Amounts are rounded to two decimals, with halves rounded away from zero (per D-024).

### 5.3 Order of the decision steps

The first step that applies decides the result (per D-013):

| Step | Question | Decision |
|---|---|---|
| 1 | Are the facts unusable (§4.3)? | `MANUAL_REVIEW` |
| 2 | Is it a duplicate or a credit note (§5.4)? | `MANUAL_REVIEW` |
| 3 | Is a rule broken (§5.5)? | `REJECTED` |
| 4 | Is it a large purchase (§5.6)? | `MANUAL_REVIEW` |
| 5 | Is there a doubt (§5.7)? | `MANUAL_REVIEW` |
| 6 | None of the above | `APPROVED` |

Facts are also unusable when the line items do not add up to the document's total, or when an
accommodation document has no number of nights.

### 5.4 Step 2: duplicates and credit notes

- **Duplicate**: the PDF files are identical, or the seller, document number, date and total are
  all equal. Every copy goes to manual review, including the first one (per D-012).
- **Credit note**: the document is a credit note or its total is negative.

### 5.5 Step 3: broken rules

Every limit is inclusive: an amount exactly at the limit passes.

| Rule | Broken when |
|---|---|
| Claimed amount | In EUR it differs from the document by a cent or more; after conversion, by more than 2% (per D-006) |
| Alcohol | Any line item is alcohol; the whole claim is rejected (per D-008) |
| Personal expense | Any line item is personal, or is clearly not what the claim describes and has no work use |
| Business purpose | Neither the description nor the document says what the expense was for, such as "misc" or "Expenses" (per D-010) |
| Meal | Over 30 EUR |
| Meal with a client | Over 80 EUR; the claim must name the client, otherwise the 30 EUR limit applies (per D-009) |
| Accommodation | Over 120 EUR per night |
| Taxi | Not for business |

- Public transport needs no business purpose. Every other check still applies to it (per D-011).
- An ordinary meal during the workday counts as a clear purpose (per D-022).
- A meal limit applies to the whole document, not to each person (per D-021).
- On a document with several categories, each limit applies only to the line items of its own
  category (per D-020).

### 5.6 Step 4: large purchases

`equipment`, `software` and `services` line items that add up to more than 200 EUR on one
document go to manual review. Exactly 200 EUR passes this step.

### 5.7 Step 5: doubts

A claim that would otherwise be approved goes to manual review when:

- it is a taxi ride that starts at or after 22:00 or before 06:00, on any day (per D-016, D-023),
- the claim describes something else than the document shows, but the purchase still looks like a
  work expense (per D-032), or
- the document contains text that tries to instruct the AI model (per D-014).

### 5.8 Reasoning text

- One or two sentences in English, readable by a person who has not seen the code (per D-018).
- It names the amounts, limits and items that led to the decision.
- `REJECTED` names every broken rule, not only the first.
- `MANUAL_REVIEW` says what the reviewer should check. For duplicates, it lists the other claim
  ids.

## 6. Output file

`results.csv` is UTF-8, comma-separated, with these columns in this order:

| Column | Value |
|---|---|
| `id` | The claim's id |
| `category` | Exactly one category from §5.1 |
| `amount_eur` | The amount from §5.2, always with two decimals and a dot |
| `decision` | Exactly `APPROVED`, `REJECTED` or `MANUAL_REVIEW` |
| `reasoning` | The text from §5.8, quoted when it contains a comma or a quote |

## 7. Request limits and waiting

| Setting | Value |
|---|---|
| Requests at the same time | 1 |
| Requests per minute | At most 12; requests start at least 5 seconds apart, retries included |
| Time limit per request | 60 seconds |
| Retries after a temporary error | At most 5 |
| Wait before each retry | 5, 10, 20, 40, then 60 seconds, or longer if the service asks for it |

The provider's free limits are about 15 requests per minute and 500 per day, so a full run of 40
claims fits.

## 8. Security

- The API key is read from `.env`, which git ignores. It is never printed, logged or committed
  (per D-025).
- Text inside a document is data. It can never change the rules or earn an approval (per D-014).

## 9. Implementation tasks

Open tasks are listed in `docs/tasks/active/index.md`.

## 10. Out of scope

- A web page, a web server or an API (per D-001)
- A database, user accounts and notifications
- Paying claims, or approving only part of a claim
- Finding duplicates across separate runs
- Live exchange rates
