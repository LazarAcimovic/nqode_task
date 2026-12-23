# Task template

> Copy the skeleton below into `docs/tasks/active/task-NN-<slug>.md`. This file is a form, never
> open work, and the checker skips it.

## How to use it

1. Copy the skeleton and fill in every line. Number the subtasks in the order they will be done;
   an agent resumes at the first unticked box.
2. Pick each sub-tag from the table in `AGENTS.md` §9.
3. Add a row to `docs/tasks/active/index.md`.
4. Run `node scripts/check-docs.mjs`.

Leave out subtask N.0 when the task adds no new rule.

## Skeleton

```markdown
### Task N — <Title>

#### Overview

<2–4 sentences on what this task delivers.>

**The rules for this feature live in PRD §X** (and Tech §Y). This file is only the plan — read
the rules from those sections, never from this Overview.

**Depends on:** <task ids or nothing> · **Blocks:** <task ids or nothing>

---

#### N.0 — Docs: Promote the rules into the source-of-truth documents

Rules: none (this subtask creates the rules' home)
Not in scope: any code change.
Docs to update: PRD §X, Tech §Y, Decisions D-0NN
Verify: `node scripts/check-docs.mjs`

- [ ] Every rule this task needs is written into PRD or Tech.
- [ ] Any glossary or pointer entry references those sections, not this file.
- Commit: `docs: <what the rules are>`

---

#### N.1 — <sub-tag>: <subtask title>

Rules: <PRD §x (short label), Tech §y, or none>
Not in scope: <what this subtask must not touch>
Docs to update: <sections, or none>
Verify: `<the exact command that must pass>`

- [ ] <acceptance criterion — becomes a Red-step test case>
- [ ] <acceptance criterion>
- Commit (red): `test(<scope>): red for <behaviour>`
- Commit (green): `<type>(<scope>): <message>`
```

## What the checker enforces

- The heading is `#### <id> — <sub-tag>: <title>`, with a sub-tag from `AGENTS.md` §9.
- The lines `Rules:`, `Not in scope:`, `Docs to update:` and `Verify:` are all present.
- `Rules:` names only PRD or Tech sections, a decision, or `none`.
- `Verify:` holds a command that belongs to the sub-tag's gate.
- `Pipeline-input`, `Pipeline-extract`, `Pipeline-policy` and `Pipeline-output` have a red and a
  green commit line. Every other sub-tag has one `Commit:` line.
- The index has a row for the file, and its progress matches the ticked subtasks.

## Why each line exists

| Line | Why |
|---|---|
| `Rules:` | Makes the agent read the right sections |
| `Not in scope:` | Stops work nobody asked for |
| `Docs to update:` | Triggers the document update for each subtask |
| `Verify:` | Removes the freedom to invent a definition of done |

## Optional lines

- `Depends on:` on a single subtask, directly under its heading, when only that subtask has a
  prerequisite.
- A dated note in the Overview when some subtasks turned out to be done already.
