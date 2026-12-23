### Task 1 — Setup and input

#### Overview

Sets up the project and loads everything the pipeline needs: the claims, the policy limits, the
exchange rates and the PDF files.

**The rules for this feature live in PRD §3 and PRD §4.3** (and Tech §1, Tech §3). This file is
only the plan — read the rules from those sections, never from this Overview.

**Depends on:** nothing · **Blocks:** Tasks 2, 3, 4, 5

---

#### 1.1 — DevOps: Project setup and input data

Rules: Tech §1 (installed and not installed), PRD §8 (key handling)
Not in scope: application code; the `start` and `check` scripts, which Task 4 adds.
Docs to update: Tech §1, Tech §2
Verify: `node scripts/check-docs.mjs`

- [x] `package.json` is private, an ES module, needs Node 24, and has the scripts `test` (Node's
      test runner over the `tests` folder) and `typecheck` (`tsc --noEmit`).
- [x] Only the packages from Tech §1 are installed, and the lock file is committed.
- [x] `tsconfig.json` is strict and allows only syntax that Node can strip, with `.ts` imports.
- [x] `.env.example` holds `GEMINI_API_KEY=` with no value and a comment on where to get a key.
- [x] `claims.csv` and all 40 PDF files are committed unchanged; `.env` is not.
- Commit: `chore: set up the project and add input data`

---

#### 1.2 — Pipeline-input: Load claims, limits, rates and documents

Rules: PRD §3 (claim columns, amounts with or without trailing zeros), PRD §4.3 (unreadable files), PRD §5.2 (rates), PRD §5.5 (limits), PRD §5.6 (large purchase), PRD §5.7 (taxi hours), Tech §3 (input stage)
Not in scope: calling the model, applying any rule.
Docs to update: Tech §2
Verify: `node --test tests/input.test.ts`

- [ ] `claims.csv` loads into claims with amounts in whole cents: `22`, `22.00`, `24.8` and
      `-20.00` all work, and quoted descriptions with commas and names such as `Đorđe` survive.
- [ ] A missing column, an amount that is not a number, or a repeated id stops with a message
      that names the row or column.
- [ ] `policy.json` holds every limit from PRD §5.5, PRD §5.6 and PRD §5.7, and is checked on load.
- [ ] `rates.json` holds units of each currency per 1 EUR, with the date and source, and is
      checked on load.
- [ ] A readable PDF loads with its bytes and a SHA-256 hash.
- [ ] A PDF that is missing, empty or not a PDF gives a reason instead of an exception.
- Commit (red): `test(input): red for loading claims, policy, rates and documents`
- Commit (green): `feat(input): load claims, policy, rates and documents`
