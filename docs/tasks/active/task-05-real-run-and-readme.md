### Task 5 — Real run and README

#### Overview

Runs the finished program against the real model, compares the results with the hand-checked
answers, and writes the README.

**The rules for this feature live in PRD §4.5 and PRD §6** (and Tech §5, Tech §6). This file is
only the plan — read the rules from those sections, never from this Overview.

**Depends on:** Task 4 · **Blocks:** nothing

---

#### 5.1 — Test: Hand-checked expected results

Rules: PRD §4.5 (what is compared), Tech §5 (never copied from a program run)
Not in scope: code.
Docs to update: Tech §2
Verify: `node scripts/check-docs.mjs`

- [ ] `expected.csv` in the `tests` folder holds id, category, amount and decision for all 40
      claims, read from the PDF files by hand before the first real run.
- Commit: `test: add hand-checked expected results`

---

#### 5.2 — Pipeline-run: Results from a real run

Rules: PRD §6 (file format), PRD §4.5 (regression check)
Not in scope: rules that mention a claim id, a file name or a seller; editing `results.csv` by hand.
Docs to update: none
Verify: `npm run check`

- [ ] `npm start` finishes against the real model, and `results.csv` has 40 rows.
- [ ] Every difference from the expected results is explained by a cause in the prompt or the
      code, and fixed there.
- [ ] The reasoning of all 40 rows is read by a person and makes sense.
- Commit: `chore: add results.csv from a real run`

---

#### 5.3 — Docs: README

Rules: PRD §4 (flows), PRD §5.3 (decision order), PRD §8 (key handling), Tech §1 (model and why)
Not in scope: code.
Docs to update: none
Verify: `node scripts/check-docs.mjs`

- [ ] How to install and run the pipeline, and how to set the API key.
- [ ] Which AI model is used and why.
- [ ] How the pipeline arrives at its results, including how unclear policy points were settled.
- [ ] What would be improved with more time.
- [ ] Bonus: how the pipeline is protected from regressions.
- [ ] Every command in the README was run and works.
- Commit: `docs: add README`
