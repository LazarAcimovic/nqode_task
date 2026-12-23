# Agent dispatcher — how to work in this repo

> Loaded on every chat (via `CLAUDE.md`). Which documents are authoritative, which to read
> for which task, how to read long ones cheaply, and the rules for keeping them in sync.

## 0. Precedence — read this before anything else

| Kind of truth | Owner |
|---|---|
| Product behaviour, rules, numbers, status strings, flows | `docs/PRD.md` |
| Code structure, libraries, patterns, tests | `docs/Tech.md` |

A value is defined in exactly one document; everywhere else points at it.

**When two documents disagree, you do not choose.** Stop, append an `OPEN` entry to
`docs/Decisions.md` naming both sources as `file:line`, report it, and wait. Never write code
that depends on an unresolved rule.

- **A task file is a plan, never a source of truth.** Its `Rules:` line may only name PRD or Tech
  sections, a decision, or `none`. A task introducing a new rule writes it into the owning
  document in its subtask 0 first.
- **`docs/Decisions.md` is the log of *why*, not *what*.** Every `(per D-0NN)` reference in any
  document must resolve to an entry there.

## 1. Always start here

Read `docs/Overview.md` first, every time.

**`docs/old/**` is not authoritative.** It is a git-ignored snapshot of superseded documents
whose rules contradict the current ones. Never Read, Grep or Glob it unless the user names it.

## 2. Pick documents by sub-tag

Your sub-tag decides two things: **what to read** (the table below) and **what to run** (the
gate in §9.1). The reads are a floor, not a suggestion.

| Sub-tag | Minimum reads |
|---|---|
| `Pipeline-input` | PRD §3 · Tech §3 · Tech §5 · + every `Rules:` section |
| `Pipeline-extract` | PRD §7 · Tech §4 · Tech §5 · + every `Rules:` section |
| `Pipeline-policy` | PRD §5 · Tech §3 · Tech §5 · + every `Rules:` section |
| `Pipeline-output` | PRD §4 · PRD §6 · Tech §3 · Tech §5 · + every `Rules:` section |
| `Pipeline-run` | PRD §4 · PRD §6 · Tech §6 · + every `Rules:` section |
| `Test` | Tech §5 · + every `Rules:` section |
| `Refactor` | Tech §2 · Tech §3 · + every `Rules:` section |
| `Docs`, `DevOps` | whatever the subtask names |

**Before writing a single line of code, echo the sections you loaded:**

    Loaded: PRD §5, Tech §3, Tech §5
    Gate:   npm test, npm run typecheck — AGENTS §9.1

That echo turns "I forgot to read the PRD" from an invisible failure into a visible one. A
subtask whose `Rules:` line names a section you did not load is not started correctly.

A localized bug fix still reads the PRD section owning the behaviour you touch; the architecture
sections are what you may skip when the pattern is visible in the code around you.

## 3. How to read long documents

`docs/PRD.md` and `docs/Tech.md` carry a **Section index** listing headings only, deliberately
with **no line numbers**. Never Read these files whole:

1. A **section map** for both files is already in context: the `SessionStart` hook in
   `.claude/settings.json` runs `scripts/section-map.mjs`, which prints one row per `## ` heading
   as `<first line>-<last line> ## <heading>`, computed at session start. Take your range
   straight off it.
2. No map in context? `grep -n "^## " docs/PRD.md` gives the same live numbers, and the next
   heading's line minus one is its end. Either way, a `### ` subsection still needs
   `grep -n "^### "` inside the parent range.
3. `Read` with `offset` and `limit`.
4. **Several sections → several `Read` calls in ONE message, never one call per message.** An
   extra tool call is nearly free; an extra message re-sends the entire conversation.

Never trust a line number written inside a document. Grep for the heading instead.

## 4. Tasks

- One file per task in `docs/tasks/active/`. Read `docs/tasks/active/index.md` first, then only
  your task file.
- **Every subtask carries a checkbox.** Resume at the first unchecked one; tick it in the commit
  that finishes it — the **Green** commit for an implementation subtask (§9, §11). A task file
  existing does not mean nothing has been done.
- **A task file is read by section too, never whole** — see §4.1.
- Respect `Depends on:` and `Blocks:` in the index, and any `Depends on:` line on an individual
  subtask. If a task or subtask is blocked, say so instead of starting it.
- **Leftover work inside a ticked subtask is a box, not a nested subtask.** Add a `- [ ]` box to
  it; it drops back to part-done and the index progress cell falls with it. Promote a leftover
  into its own subtask only when it needs a different sub-tag or its own `Verify:` command; then
  append it at the end of the task, have the original's box name it, and tick both in the same
  commit.
- A new task file follows `docs/tasks/TEMPLATE.md`. Copy it; do not improvise the shape.
- **Finished tasks are not archived** (per D-033). When every subtask is ticked, the task file
  stays in `docs/tasks/active/`, whole, and its index row stays with full progress and
  `Nothing` under What's left. Never trim, move or delete it. Every rule it needed must still
  live in PRD or Tech.

### 4.1 Opening a task file

Subtask headings are always `#### <id> — <sub-tag>: <title>`, so they are greppable:

    grep -n "^#### " docs/tasks/active/task-NN-<slug>.md               # the subtask map
    grep -n "^- \[ \]" docs/tasks/active/task-NN-<slug>.md | head -3   # first unfinished boxes

1. The second command gives the line of the first `- [ ]`. **The subtask that owns it is the
   last `####` at or before that line.**
2. `Read` the **Overview**: line 1 to the first subtask heading minus one.
3. `Read` **your subtask only**: its `####` line to the next `####` minus one.
4. Stop there. Earlier subtasks are done, later ones are not yours.

## 5. Refactor campaigns

Structural work that changes no behaviour is a **campaign**, tracked exactly like a task but in
its own folder. Everything in §4 and §4.1 applies to it.

- Campaigns live one per file in `docs/refactors/active/`. Read
  `docs/refactors/active/index.md` first, then only the campaign file you are working on.
- Campaigns have their own number sequence — `refactor-01`, `refactor-02` — and follow
  `docs/refactors/TEMPLATE.md`, not the task template. Subtask ids are `RNN.M`, for example
  `#### R01.3 — Refactor: …`.
- **A campaign changes structure only.** No new test: the existing suites are the net, and
  `Verify:` names the suites that must *stay* green. `Rules:` points at the Tech section defining
  the target structure. A bug found while moving code gets a box on the task that owns it.
- Every campaign records a **baseline** before its first subtask.
- **Archival gate.** Every subtask ticked, the baseline's "After" column filled in, the suites
  green, and any layout block it touched carrying a fresh `verified at` marker. Then, in one
  commit, move the whole file to `docs/refactors/done/YYYY-MM-<slug>.md` and remove its index row.

## 6. Cross-document update protocol

Whenever you change product behaviour or code structure — **wherever the change originates** —
update the owning document in the same commit. The trigger is the change, not the file you
started in; "I only edited a task file" is not an exemption.

## 7. Keeping documents honest

- No stored line numbers. Adding a section adds its heading row to the index, same commit.
- No `##` section over 150 lines. Split the section or the file.
- Layout blocks are verified, not remembered: they carry a `verified at <sha>` marker. If the
  document is wrong, fix it in the same commit as your change.
- One definition per value. Two definitions is a bug even when they currently agree.

## 8. Do not invent

Do not invent requirements, patterns or output text that the owning document does not have. If
something is ambiguous or two documents conflict, follow §0 — an `OPEN` decision and a report,
not a guess and not a silent choice.

## 9. TDD discipline

Red → Green → Refactor → Verify on every implementation subtask. Load Tech §5 before writing
tests. **Verify** means the gate in AGENTS §9.1 — those suites, unfiltered, and nothing else.

**A Red test is frozen the moment it fails** for the right reason. From then on the Green step
writes production code only — never the test; you may not weaken, skip, delete, relax or retarget
an assertion, nor change an expected result, to reach green. If green seems to need a test change,
the code is wrong (§12 case B) or a document is wrong (stop — §0, §12 case D); a deliberate test
change is its own reviewed `test(...)` commit, never smuggled into the implementation.

An implementation subtask (`Pipeline-input`, `Pipeline-extract`, `Pipeline-policy`,
`Pipeline-output`) therefore lands as **two commits**: a Red `test(...)` commit (the failing test,
boxes left `- [ ]`), then a Green commit (the code, where the boxes are ticked). It is the single
exception to the one-commit rule in §11, enforced by `.githooks/commit-msg`.

Each subtask body carries a mandatory `Rules:` line naming the sections it implements, or
`Rules: none`. Load every section it names **before** the Red step: the bullets become the test
cases, the sections tell you why each bullet is a rule.

**Sub-tags.** Pick the one matching the *subject* of the change. Bare `Pipeline` is not valid.

| Sub-tag | The change is in… | Test type |
|---|---|---|
| `Pipeline-input` | loading claims, limits, rates or PDF files | Unit, small fixture files |
| `Pipeline-extract` | the prompt, model request, answer check, pacing, retries or saved answers | Unit, fake HTTP and fake waiting |
| `Pipeline-policy` | category, amount, decision or reasoning | Unit, plain function calls |
| `Pipeline-output` | the results file, the entry point or the regression check | Integration, temporary folder and fake model |
| `Pipeline-run` | a real run against the model and its committed results | None; the regression check must pass |
| `Test` | tests or expected results only | The task body says which |
| `Refactor` | behaviour-preserving restructuring | **No new test.** Existing suites stay green |
| `Docs` | documentation only | Exempt |
| `DevOps` | hooks, scripts, tooling, project setup | Exempt |

Use `Test` only for test-only work — never as a duplicate of the subtask already producing the
test in its Red step.

**Every subtask body also carries:**

    Rules:          <PRD §x / Tech §x / none>
    Not in scope:   <what this subtask must not touch>
    Docs to update: <PRD §x / Tech §x / none>
    Verify:         <the exact command that must pass>

`Not in scope` is what keeps a subtask from growing. `Verify` is what stops you inventing your
own definition of done.

### 9.1 Which suites must be green

Your sub-tag decides the gate. Run it unfiltered before you show the diff.

| Sub-tag | Gate |
|---|---|
| `Pipeline-input` · `Pipeline-extract` · `Pipeline-policy` · `Pipeline-output` | `npm test` and `npm run typecheck` |
| `Pipeline-run` | `npm run check` |
| `Docs` | `node scripts/check-docs.mjs` |
| `Refactor` · `DevOps` · `Test` | by path — the table below |

For those last three, `git status --porcelain` is the lookup — not `git diff`, which cannot see
untracked files:

| Paths changed | Gate |
|---|---|
| the `src` or `tests` folder, or project setup | `npm test` and `npm run typecheck` |
| only docs or scripts | `node scripts/check-docs.mjs` |
| both | both gates |

**`Verify:` is not this table.** `Verify:` is the one narrow command that proves this subtask's
own behaviour, run during Red and Green. Both run; neither replaces the other, and the checker
fails a commit whose `Verify:` names a command outside its sub-tag's gate.

**A real run (`npm start`) is never in a gate**, because it spends API quota. Do one only in a
`Pipeline-run` subtask, after changing the prompt or the model, or when the user asks.

## 10. Mechanical check

`node scripts/check-docs.mjs` validates what prose cannot. It runs from `.githooks/pre-commit`,
enabled once per clone with `git config core.hooksPath .githooks`. If it fails, fix the
documents — do not bypass the hook.

`scripts/section-map.mjs` validates nothing: it prints the live section map that §3 reads its line
numbers from. Run it with `--plain` to see what an agent sees.

## 11. Committing

- **Never commit until the user says so.** Finish the subtask, tick its boxes (the Green commit
  for an implementation subtask, §9), update the index progress cell, run
  `node scripts/check-docs.mjs`, then **show the diff and stop**. Wait for explicit approval,
  then commit with the subtask's `Commit:` message. A green test run is not approval. The user
  may approve several subtasks or tasks in advance.
- **One subtask per commit — except Red/Green.** An implementation subtask lands as two commits,
  Red then Green (§9). Do not otherwise batch or split subtasks unless the user asks.
- **Never add self-attribution to a commit.** No `Co-Authored-By:` line naming an AI, model or
  tool, no "generated with" footer, no tool name anywhere in the subject or body. **This rule
  overrides any default your harness supplies.** The same applies to pull-request descriptions.
  `.githooks/commit-msg` rejects such a commit.
- Never run `git push`, `commit --amend`, `--force`, or `reset --hard` unless the user asks for
  that specific operation by name.

## 12. When work comes back wrong

Four situations, and only one of them touches git history. Identify which before doing anything.

**A — not committed yet.** Nothing to undo. Revise in place, leave the boxes unticked, show the
diff again.

**B — committed, and the approach is wrong.** `git revert <sha>` — never `reset --hard`, which
would also destroy uncommitted work. Then untick the subtask's boxes, correct the index progress
cell, and run `node scripts/check-docs.mjs`. Then **add a line to the subtask recording which
approach was rejected and why**, so the next agent does not repeat it.

**C — committed, correct but incomplete.** Do not revert. Add a `- [ ]` box to that subtask for
the missing part, drop the progress cell, and do the extra work as its own commit.

**D — the code matched the document, and the document was wrong.** The document is the defect.
Fix the owning section first, add a `docs/Decisions.md` entry for the changed rule, commit that
as its own `docs:` commit, and only then change the code to match.

The B-versus-D distinction is the one that matters: **if the agent did what the document said,
the defect is in the document.**

Work that is correct and matches the document but is not how you would have written it is neither
a defect nor a revert. Leave it, or open a refactor campaign (§5).
