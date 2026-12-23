# Decision log

> Append-only. One numbered entry per resolved question. **Never edit or renumber an existing
> entry**: supersede it and mark the old one `Superseded by D-0NN`. The one allowed edit is
> closing an `OPEN` entry once the user has answered it.
>
> Any `(per D-0NN)` reference in any document must resolve here.
> An entry is **not** a source of truth: it records *why* a rule is what it is. The rule itself
> lives in PRD or Tech.

### D-001 — Which language and form does the program take?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** TypeScript on Node 24, run from the command line. No Express and no frontend.
**Lives in:** PRD §10, Tech §1
**Why:** The assignment accepts a command-line program, and nothing needs to call it over HTTP.

### D-002 — Which AI model is used?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Google Gemini, model `gemini-flash-lite-latest`.
**Lives in:** Tech §1
**Why:** It is free, reads PDFs, and its daily limit is well above the 40 requests of a run.

### D-003 — Does the AI model or the code make the decision?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** The model extracts facts; code applies the policy.
**Lives in:** Tech §3
**Why:** The same facts always give the same decision, and the rules can be tested without a model.

### D-004 — How does the model receive a document?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** As the PDF file itself, not as extracted text.
**Lives in:** Tech §4
**Why:** Text extraction mixed up rows: for `document_832.pdf` it put 8.00 next to TOTAL instead of 95.00.

### D-005 — What happens with a document that is not in EUR?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Use the rate printed on it, otherwise a rates file in the repository.
**Lives in:** PRD §5.2
**Why:** Results stay reproducible. All 40 current documents are in EUR, so this is a safeguard.

### D-006 — How closely must the claim match the document?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** To the cent in EUR, within 2% after conversion.
**Lives in:** PRD §5.5
**Why:** Only a difference in exchange rates is a legitimate reason for a mismatch.

### D-007 — What is the outcome when a rule is broken and the policy names none?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** `REJECTED`.
**Lives in:** PRD §5.3
**Why:** The policy says "manual review" explicitly in the cases where it wants one.

### D-008 — What if only part of a receipt is alcohol?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Reject the whole claim and name the alcohol.
**Lives in:** PRD §5.5
**Why:** There is no "partly approved" outcome.

### D-009 — What if a client meal does not name the client?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** The ordinary meal limit applies.
**Lives in:** PRD §5.5
**Why:** The policy ties the higher limit to stating the client's name.

### D-010 — What if the business purpose is missing or vague?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** `REJECTED`.
**Lives in:** PRD §5.5
**Why:** Policy rule 7 requires a clear purpose for every claim.

### D-011 — Does public transport need a business purpose?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** No, but the amount, duplicate, credit note and personal expense checks still apply.
**Lives in:** PRD §5.5
**Why:** Policy rule 2 says public transport is always approved; that should not hide a wrong amount.

### D-012 — How are duplicates found, and which copies are reviewed?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Identical files, or equal seller, number, date and total. Every copy is reviewed.
**Lives in:** PRD §5.4
**Why:** Policy rule 9 covers the document, not only its later copies. Claims 8 and 23, and 21 and 25, use identical files.

### D-013 — Which outcome wins when several rules apply?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Duplicate or credit note first, then a broken rule, then a purchase over the limit.
**Lives in:** PRD §5.3
**Why:** A duplicate always needs a person, while a personal purchase is rejected whatever it cost.

### D-014 — What if a document contains text aimed at the AI model?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Ignore it and apply the rules, but review the claim if it would have been approved.
**Lives in:** PRD §5.7, PRD §8
**Why:** Such text must never earn an approval. None was found in the 40 current documents.

### D-015 — How is the pipeline protected from regressions?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** A hand-checked set of expected results and a command that compares a run with it.
**Lives in:** PRD §4.5
**Why:** It shows at once whether a prompt or model change broke something, and covers the bonus.

### D-016 — What happens to the taxi claim at 03:10 on a Saturday (claim 33)?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** `MANUAL_REVIEW`.
**Lives in:** PRD §5.7
**Why:** The time makes a business meeting doubtful but does not prove the ride was private.

### D-017 — Which amount is written to the results?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** The document's amount. If the document cannot be read, the claimed amount.
**Lives in:** PRD §5.2, PRD §4.3
**Why:** The document is the evidence. The fallback for unreadable documents is an agent default, not discussed.

### D-018 — Who writes the reasoning text?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** The code, in English, from the facts and the rule that applied.
**Lives in:** PRD §5.8
**Why:** The explanation then always agrees with the decision.

### D-019 — How does the program respect API limits and survive errors?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** One request at a time, at most 12 per minute, with growing waits between retries and saved answers. After 3 claims in a row fail, stop calling the model.
**Lives in:** PRD §7, PRD §4.2, PRD §4.4
**Why:** It stays under the free limit of about 15. The stop after 3 failures is an agent default, not discussed: without it, an outage would cost minutes of waiting for every remaining claim.

### D-020 — How do the limits apply to a document with several categories?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Each limit applies only to the line items of its own category. The 200 EUR limit applies to equipment, software and services together.
**Lives in:** PRD §5.5, PRD §5.6
**Why:** Claim 17 is a 140 EUR hotel invoice with a 110 EUR room, a 20 EUR dinner and 10 EUR parking. It is approved; comparing the full 140 EUR with 120 EUR would reject it.

### D-021 — Is the client meal limit per document or per person?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Per document.
**Lives in:** PRD §5.5
**Why:** Claim 9 is 95 EUR for three people. It is rejected; a limit per person would approve it. The policy mentions no number of people.

### D-022 — Is "Lunch during the workday" a clear business purpose?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Yes.
**Lives in:** PRD §5.5
**Why:** Claim 6 depends on it. The policy allows ordinary meals up to 30 EUR without asking for a client or a trip.

### D-023 — Which hours make a taxi ride doubtful?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** A start between 22:00 and 06:00, on any day.
**Lives in:** PRD §5.7
**Why:** D-016 needs a general rule. A fixed window gives the same result every time, unlike asking the model whether a ride looks suspicious.

### D-024 — How are ties and halves handled?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** On a category tie, the first one on the document wins. Halves round away from zero.
**Lives in:** PRD §5.1, PRD §5.2
**Why:** Agent default, not discussed. No current document reaches either case.

### D-025 — Where is the API key kept?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** In a local `.env` file that git ignores; the user fills it in.
**Lives in:** PRD §8, Tech §6
**Why:** The assignment forbids committing the key.

### D-026 — How is a failing test protected from being weakened?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** The failing test and the code are separate commits, and a commit hook keeps test files out of code commits.
**Lives in:** Tech §5
**Why:** Code must satisfy the test, not the other way round. The hook is local and can be bypassed on purpose, so reading the diff remains the real safeguard.

### D-027 — Which parts of the documentation system are left out?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Separate backend and frontend architecture files, a UI document, a database document, and the prompt checker.
**Lives in:** —
**Why:** This is one command-line program with no UI and no database, and the prompt itself is not in the repository.

### D-028 — Who can use the program, and what may they do?

**Decided:** 2026-12-23 · **Status:** N/A
**Answer:** There are no accounts, roles or separate customers.
**Lives in:** —
**Why:** One person runs the program on their own computer.

### D-029 — Do any objects change state, expire or get deleted?

**Decided:** 2026-12-23 · **Status:** N/A
**Answer:** No. Each run writes a new results file, and no rule depends on a deadline or a timezone.
**Lives in:** —
**Why:** The policy sets no submission deadline, and dates are used exactly as printed.

### D-030 — Is anyone notified of a result?

**Decided:** 2026-12-23 · **Status:** N/A
**Answer:** No. The results file and the terminal output are the only outputs.
**Lives in:** —
**Why:** The assignment asks only for the file.

### D-031 — Is data stored or seeded in a database?

**Decided:** 2026-12-23 · **Status:** N/A
**Answer:** No. Input and output are files.
**Lives in:** —
**Why:** A run handles about 40 claims, which fit in memory without paging or search.

### D-032 — What if the claim describes something else than the document shows, but it is still for work?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** `MANUAL_REVIEW`.
**Lives in:** PRD §5.7
**Why:** The description may simply be wrong. A personal purchase is different and is rejected (claim 10).

### D-033 — Are finished task files archived?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** No. They stay whole in the active folder, with every box ticked.
**Lives in:** AGENTS §4
**Why:** The people who review this assignment should be able to see how the work was planned.

### D-034 — Are the agent defaults in D-017 and D-019 confirmed?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** Yes, both: the claimed amount for unreadable documents, and stopping after 3 failed claims in a row.
**Lives in:** PRD §4.2, PRD §4.3
**Why:** The user confirmed them before implementation started.

### D-035 — What is cut first if time runs out?

**Decided:** 2026-12-23 · **Status:** Accepted
**Answer:** The regression check command and its expected results. The README then only describes them.
**Lives in:** PRD §4.5
**Why:** The assignment treats regression protection as a bonus and accepts a description.
