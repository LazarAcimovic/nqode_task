# Expense claim pipeline

A command-line program that reads employee expense claims (`claims.csv`) and their PDF documents
and writes a category, an amount in EUR, a decision and a short explanation for each claim to
`results.csv`.

Results of the committed run: 40 claims: 22 `APPROVED`, 8 `REJECTED`, 10 `MANUAL_REVIEW`.

## Quick start

1. Install Node 24, then run `npm install`.
2. Copy `.env.example` to `.env` and paste a Gemini key from https://aistudio.google.com/api-keys
   after `GEMINI_API_KEY=`.
3. Run `npm start`.

A full run takes about 4 minutes because requests are paced. Each valid model answer is saved in
the `cache` folder, so a second run reuses it instead of asking again.

| Command | Does |
|---|---|
| `npm run check` | Compares `results.csv` with `tests/expected.csv` |
| `npm test` | Runs the tests; needs no key and no network |
| `npm run typecheck` | Checks the types |

`npm start -- <folder>` and `npm run check -- <folder>` work on another folder. For `npm start` it
needs `claims.csv`, `documents/`, `policy.json`, `rates.json` and a key (in its `.env` or in the
environment).

## AI model

`gemini-flash-lite-latest`, because it is free, reads PDF files directly and its daily limit is
far above the 40 requests of a run. It is called over plain HTTP, without an SDK.

## How it reaches a result

The model only extracts facts (seller, total, line items, time and so on). Code applies the
policy. So the same facts always give the same decision, every rule can be tested without a model,
and text in a document cannot simply ask for an approval.

The PDF file itself is sent, not extracted text: text extraction put 8.00 next to TOTAL on one
receipt whose total is 95.00.

```
input (claims, limits, rates, PDFs) -> extract (model facts) -> policy (decision) -> output (CSV)
```

The first step that applies decides:

| Step | Question | Decision |
|---|---|---|
| 1 | Are the facts unusable (unreadable document, no answer, lines that do not add up)? | `MANUAL_REVIEW` |
| 2 | Is it a duplicate or a credit note? | `MANUAL_REVIEW` |
| 3 | Is a rule broken? | `REJECTED` |
| 4 | Are equipment, software and services together over 200 EUR? | `MANUAL_REVIEW` |
| 5 | Is there a doubt (night taxi, other purchase than described, text aimed at the AI)? | `MANUAL_REVIEW` |
| 6 | None of the above | `APPROVED` |

## Unclear policy points

| Point | Choice | Example claim |
|---|---|---|
| A rule is broken and the policy names no outcome | Rejected | 13 |
| The same document is used twice | Every copy is reviewed | 8 and 23, 21 and 25 |
| An invoice mixes categories | Each limit applies only to its own lines | 17 |
| Client meal limit | Per document, not per person | 9 |
| Taxi between 22:00 and 06:00 | Reviewed: the time is doubtful but proves nothing | 33 |
| A receipt includes alcohol | The whole claim is rejected | 1 |
| The business purpose is vague | Rejected | 11, 29 |

The other choices and their reasons are in [docs/Decisions.md](docs/Decisions.md).

## Rate limits and errors

- One request at a time, at most 12 per minute, starts at least 5 seconds apart, 60 seconds per
  request.
- HTTP 429, 500, 503, network errors and timeouts are retried up to 5 times, after 5, 10, 20, 40
  and 60 seconds, or longer if the service asks.
- A document that cannot be read, a claim that runs out of retries, or an answer that is still
  invalid after one repeated request goes to `MANUAL_REVIEW` with category `other` and the claimed
  amount. The run continues.
- After 3 claims in a row run out of retries the service is treated as down and no more requests
  are sent. Saved answers are still used.
- A missing or refused key stops the run and leaves `results.csv` untouched.

During the trial run the service returned HTTP 503 six times and the run still finished.

## Protection against regressions

`tests/expected.csv` was written from the PDF files before the first real run. After a change to
the prompt or the model, run `npm start` and then `npm run check`: it compares category, amount and
decision for every claim and exits with 1 on a difference. The reasoning is not compared, because
wording may change. Unit tests cover the policy rules without the model.

What I would add:

- Run the check in CI on every change to the prompt or the model.
- Run each document several times, to catch unstable answers.
- Add more documents of the hard kinds: scans, other currencies, text aimed at the AI.
- Compare the extracted facts, not only the decision, so that a wrong reading that happens to give
  the right decision is seen. The first trial run showed why: all 40 decisions were right, but one
  explanation was wrong because of one wrongly read fact.

## With more time

- Pin the model version instead of using a `latest` alias.
- Find duplicates across separate runs.
- A small review page for the claims that need a person.
- An upper limit on the wait that the service may ask for.

## Where things are

- `src/`: the program, one module per stage; `src/cli.ts` is the entry point.
- `tests/`: unit and command-line tests, and the expected results.
- `docs/`: `PRD.md` (rules), `Tech.md` (code structure), `Decisions.md` (why), `tasks/` (the plan).
  Finished task files are kept in `docs/tasks/active/` on purpose.

## How the application was built

The assignment does not ask for this, but it shows the workflow.

- **Application architecture:** Opus 5.6, as the main agent and orchestrator. It planned the
  application with me, wrote the rules down in `docs/` and split the work into the tasks in
  `docs/tasks/active/`.
- **Task implementation:** a Sonnet subagent, one task at a time.
- **Verification:** after each task, Opus checked the Sonnet report against the code, the tests and
  the rules. If something was wrong, it found the cause and started a new Sonnet subagent to fix
  it. This repeated until the whole program was done.
