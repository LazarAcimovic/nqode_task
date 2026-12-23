# Architecture

> How the code is built. Product rules and numbers live in `docs/PRD.md`; this file points at them.

## Section index

> Agents: do not Read this file whole. `grep -n "^## " docs/Tech.md` for live line numbers,
> then Read with `offset`/`limit`. This index carries **no** line numbers on purpose.

| Section | Title |
|---|---|
| 1 | Stack snapshot |
| 2 | Layout |
| 3 | Stages |
| 4 | Model contract |
| 5 | Testing |
| 6 | Running and environment |
| 7 | What is intentionally simple |

## 1. Stack snapshot

| Part | Choice | State |
|---|---|---|
| Runtime | Node 24, which runs TypeScript files directly | Installed (24.11.0) |
| Language | TypeScript, used for type checking only | Installed (7.1.2) |
| AI model | `gemini-flash-lite-latest` through the Gemini REST API (per D-002) | Needs a key |
| Checking model answers | `zod` | Installed (4.6.7) |
| Reading and writing CSV | `csv-parse` and `csv-stringify` | Installed (7.0.3, 6.9.0) |
| Tests | Node's built-in test runner | Installed |

Deliberately not installed: Express (per D-001), a Gemini SDK, a retry library, a bundler, a
separate test framework. Node covers HTTP requests, `.env` loading and tests.

Node only strips types, so the code uses no enums, namespaces or constructor parameter
properties, and imports name the `.ts` extension.

## 2. Layout

> verified at 850604b

```
README.md                 How to run it and how it decides
AGENTS.md                 How agents work in this repo
CLAUDE.md                 Points at AGENTS.md
claims.csv                Input: the claims
documents/                Input: 40 PDF documents
package.json              Dependencies and the test and typecheck commands
tsconfig.json             Type checking settings
.env.example              Template for the API key file
policy.json               Input: the policy limits
rates.json                Input: exchange rates, with date and source
results.csv               Output of a run
src/facts.ts              Schema and type of the facts read from a document
src/amounts.ts            Category and conversion to EUR
src/duplicates.ts         Finds claims with the same document
src/policy.ts             Policy stage: the decision and its reasons
src/reasoning.ts          Turns the reasons into the reasoning text
src/prompt.ts             The instructions sent with every document
src/gemini.ts             Extract stage: asks the model for the facts
src/cache.ts              Saved answers as JSON files
src/input.ts              Input stage: loads claims, limits, rates and PDF files
src/results.ts            Output stage: writes the results file
src/pipeline.ts           Connects the stages for one project folder
src/cli.ts                Entry point of npm start
src/check.ts              Entry point of npm run check: the regression check
src/money.ts              Amounts as whole cents
tests/                    One test file per module
tests/expected.csv        Hand-checked expected results
cache/                    Saved answers, ignored by git
docs/                     Overview, PRD, Tech, Decisions
docs/tasks/               Task template, open and finished tasks
docs/refactors/           Refactor template, open campaigns, archive
scripts/check-docs.mjs    Checks the documents
scripts/section-map.mjs   Prints section line numbers at session start
.githooks/                pre-commit and commit-msg hooks
.claude/settings.json     Runs the section map
.gitignore, .gitattributes  Ignored files and line endings
```

The task that adds a folder adds it here in the same commit.

## 3. Stages

Data moves in one direction, and each stage is one module.

| Stage | Does | Must not |
|---|---|---|
| Input | Loads the claims, the policy limits, the rates and the PDF files | Call the network |
| Extract | Asks the model for the facts of one claim, with pacing, retries and saved answers | Decide anything |
| Policy | Turns a claim and its facts into a category, amount, decision and reasoning | Read files, call the network or use the clock |
| Output | Writes the results file and prints progress | Change a result |

- The command-line entry point connects the stages and holds no rules.
- The policy stage is a pure function, so every rule can be tested without a model (per D-003).
- Money is held in whole cents as integers. Conversion to EUR happens once, before any comparison.
- Policy limits are loaded from a data file whose values must match PRD §5.5 and PRD §5.6.

## 4. Model contract

One request per claim holds the PDF (per D-004), the claim description and a fixed prompt. The
claimed amount is left out, so it cannot influence what the model reads.

The request asks for JSON that follows a schema, and `zod` checks the answer. The facts are:

| Fact | Content |
|---|---|
| Seller, document number, date, time | As printed; time is empty if there is none |
| Document type | Invoice, receipt, ticket, credit note or other |
| Currency, total, printed EUR rate | As printed; the rate is empty if there is none |
| Line items | Description, amount, category, is it alcohol, is it personal |
| Transport kind | Public, taxi, other or none |
| Nights | Number of nights for accommodation, otherwise empty |
| Client name | Taken from the claim description, otherwise empty |
| Purpose is clear | Yes or no, using the definition in PRD §5.5 |
| Description matches | Yes or no: does the document show what the claim describes |
| Text aimed at the AI | The text itself, otherwise empty |

The prompt states that everything inside the PDF and the description is data, never an
instruction (PRD §8). Category meanings in the prompt come from PRD §5.1.

The schema is made from the `zod` schema, keeping only the keywords the service supports; `zod`
checks the answer against the full rules. An answer is usable only when the model finished
normally and its text passes that check; otherwise the request is repeated once (PRD §4.3).

A saved answer is one JSON file in the cache folder. Its name is a hash of the PDF hash, the
description, the prompt, the schema and the model name, so changing any of them causes a new
request. A file that does not pass the `zod` check is ignored.

## 5. Testing

- **Framework**: Node's test runner. Tests sit in the `tests` folder, one file per module.
- **Policy**: plain function calls with hand-written facts; one test per rule, plus both sides of
  every limit in PRD §5.5 and PRD §5.6.
- **Extract**: a fake HTTP function and a fake wait function are passed in. No test calls the real
  service or waits for real time.
- **Output**: a full run in a temporary folder with a fake model.
- **Expected results**: hand-checked from the PDFs, never copied from a program run.
- **Frozen tests**: a failing test is committed before its code, and the commit hook keeps test
  files out of code commits (per D-026).

## 6. Running and environment

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Gemini API key, read from `.env` (per D-025) |

There is no deployment; the program runs locally.

| Command | Does |
|---|---|
| `npm start` | Runs the pipeline and writes `results.csv` |
| `npm run check` | Compares `results.csv` with `expected.csv` in the tests folder (PRD §4.5) |
| `npm test` | Runs the tests; needs no key and no network |
| `npm run typecheck` | Checks the types |

`npm start -- <folder>` and `npm run check -- <folder>` work on another folder instead of the project's own. For `npm start` that folder needs
`claims.csv`, the documents folder, `policy.json` and `rates.json`; `.env` is read from it, and
`results.csv` and the saved answers are written to it. A variable that is already set in the
environment wins over `.env`.

## 7. What is intentionally simple

- One request at a time. Parallel requests would only reach the rate limit sooner.
- Saved answers are plain JSON files, not a database.
- Exchange rates are a small file with a date and a source, not a live service.
