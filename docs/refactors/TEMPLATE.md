# Refactor campaign template

> Copy the skeleton below into `docs/refactors/active/refactor-NN-<slug>.md`. A campaign changes
> structure only; nothing it does is visible to the operator or in the results. The checker skips
> this file.

## How to plan a campaign

1. **Measure the problem.** "426 lines holding six modules", not "cleaner code".
2. **Write the target structure into `docs/Tech.md`** if it is not there yet.
3. **List every path** the campaign will touch, and list what looks related but stays untouched.
4. **Capture the baseline** before the first move: suite counts, type check, regression check.
5. **Order the moves** so the suites stay green after each one: one path, one move, one commit.
6. **Close with two subtasks**: refresh the layout block, then archive the campaign.
7. Add a row to `docs/refactors/active/index.md` and run `node scripts/check-docs.mjs`.
8. **Wait for approval before the first move.**

`RNN` is `R` plus the campaign's two-digit number, so `refactor-01-<slug>.md` has subtasks
`R01.1`, `R01.2` and so on.

## Skeleton

```markdown
### Refactor NN — <Title>

#### Overview

<The structural problem as a measurement.>

**The target structure is defined in Tech §X.** This file is only the plan for getting there.
**No behaviour changes in this campaign** — a bug found while moving code is left alone and gets
a box on the task that owns it.

**Depends on:** <ids, or nothing> · **Blocks:** <ids, or nothing>

#### Baseline

| Measure | Before | After (fill in at the end) |
|---|---|---|
| `npm test` | <n> tests passing | |
| `npm run typecheck` | clean | |
| `npm run check` | no differences | |
| <the thing being fixed> | <the measurement> | |

#### Out of scope

- <what looks related and is deliberately untouched, and why>

#### Rollback

Each subtask is one commit touching one path. If a step breaks a suite and the cause is not
obvious within a few minutes, `git revert` that commit and record what failed in the box.

---

#### RNN.1 — Refactor: <one path, one move — repeat this shape per path>

Rules: <Tech §x (the target structure), or none>
Not in scope: any behaviour change, and any rename beyond the move.
Docs to update: <Tech §2, or none>
Verify: `npm test` and `npm run typecheck`

- [ ] Every import of the old path is found; the count is in the commit message.
- [ ] <the move itself>
- [ ] No reference to the old path remains.
- [ ] The named suites are green.
- Commit: `refactor(<scope>): <what moved where>`

---

#### RNN.2 — Docs: Refresh the layout block

Rules: Tech §2 (the layout block is verified, not remembered)
Not in scope: code.
Docs to update: Tech §2
Verify: `node scripts/check-docs.mjs`

- [ ] The layout block is regenerated from a real directory listing.
- [ ] The `verified at <sha>` marker is updated.
- Commit: `docs(tech): refresh the layout block`

---

#### RNN.3 — Docs: Archive the campaign

Rules: none
Not in scope: code.
Docs to update: none
Verify: `node scripts/check-docs.mjs`

- [ ] The baseline's "After" column is filled in and the suites are green.
- [ ] The file is moved to `docs/refactors/done/YYYY-MM-<slug>.md` and its index row is removed.
- Commit: `docs: archive refactor NN`
```

## Why this is not the task template

- A **baseline** proves that nothing changed; a task has nothing to compare with.
- An **out of scope** list matters more here, because everything nearby looks worth cleaning up.
- A **rollback** line exists because a refactor that breaks something has no feature to justify it.
