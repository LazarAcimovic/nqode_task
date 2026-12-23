### Task 4 — Command-line program

#### Overview

Connects the stages into one command that writes `results.csv`, and adds a second command that
compares a run with the expected results.

**The rules for this feature live in PRD §4 and PRD §6** (and Tech §3, Tech §6). This file is only
the plan — read the rules from those sections, never from this Overview.

**Depends on:** Tasks 2, 3 · **Blocks:** Task 5

---

#### 4.1 — Pipeline-output: Run the pipeline and write results

Rules: PRD §4.1 (steps), PRD §4.2 (missing or refused key), PRD §4.3 (every claim gets a row), PRD §6 (file format), Tech §3 (the entry point holds no rules)
Not in scope: a real run against the model.
Docs to update: Tech §2, Tech §6
Verify: `node --test tests/pipeline.test.ts`

- [x] `npm start` runs the pipeline on the files in the project folder.
- [x] `results.csv` has exactly the columns of PRD §6 and one row per claim, in input order, with
      amounts such as `22.00` and `-20.00`, and quotes around text with commas.
- [x] A test runs the whole pipeline in a temporary folder with a fake model and covers all three
      decisions, a duplicate pair and an unreadable PDF.
- [x] A failure for one claim does not stop the others.
- [x] A missing key stops before any request, with a message that says how to set it, exit code 1
      and an untouched `results.csv`. A refused key does the same.
- [x] The file is replaced only when all results are ready.
- [x] Progress appears for each claim, and the final count per decision at the end.
- Commit (red): `test(output): red for running the pipeline`
- Commit (green): `feat(output): run the pipeline and write results.csv`

---

#### 4.2 — Pipeline-output: Regression check

Rules: PRD §4.5 (what is compared)
Not in scope: the expected results themselves, which are 5.1.
Docs to update: Tech §2, Tech §6
Verify: `node --test tests/check.test.ts`

- [x] `npm run check` compares `results.csv` with `expected.csv` in the `tests` folder on category,
      amount and decision.
- [x] Every difference shows the claim id, the column, the expected and the actual value.
- [x] A missing or an extra claim is a difference.
- [x] The exit code is 1 with differences and 0 without. The reasoning is not compared.
- Commit (red): `test(output): red for the regression check`
- Commit (green): `feat(output): regression check`
