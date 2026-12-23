# Expense pipeline — Project Overview

> One-stop orientation for every agent. Always load this first. Deliberately short.

## 1. What this is

A command-line program for the nQode practical assignment. It reads 40 employee expense claims
and their PDF documents. An AI model reads each document, and code applies the company's expense
policy. The result is one CSV row per claim with a category, an amount in EUR, a decision and a
short explanation.

## 2. Actors

- **Operator**: runs the program and sets the API key.
- **Reviewer**: reads the results and handles the claims marked for manual review.
- **Employee**: submitted the claim; appears only as data.

## 3. Where to find what — pointer map

| Concern | Primary document |
|---|---|
| Project orientation, glossary | `docs/Overview.md` (this file) |
| Rules, limits, flows, output format | `docs/PRD.md` |
| Why a rule is what it is | `docs/Decisions.md` |
| Libraries, stages, model contract, testing | `docs/Tech.md` |
| Open tasks | `docs/tasks/active/index.md` |
| Archived tasks | `docs/tasks/done/YYYY-MM.md` |
| Open refactor campaigns | `docs/refactors/active/index.md` |

Concept → where its rules live:

- Categories → PRD §5.1
- Amounts and currencies → PRD §5.2
- Order of the decision steps → PRD §5.3
- Limits and broken rules → PRD §5.5
- Reasoning text → PRD §5.8
- Results file → PRD §6
- Pace, retries and waiting → PRD §7
- What the model returns → Tech §4

## 4. Glossary

- **Claim**: one row of the input file, an employee's request for money. Rules: PRD §3.
- **Document**: the PDF invoice or receipt attached to a claim. Rules: PRD §3.
- **Line item**: one row on a document, with its own amount and category. Rules: PRD §5.1.
- **Facts**: what the AI model read from a document, before any decision. Rules: Tech §4.
- **Decision**: approved, rejected or manual review. Rules: PRD §5.3.
- **Duplicate**: the same document attached to more than one claim. Rules: PRD §5.4.
- **Credit note**: a document that returns money, with a negative total. Rules: PRD §5.4.
- **Doubt**: a reason to review a claim that breaks no rule. Rules: PRD §5.7.
- **Saved answer**: a model answer kept on disk so a new run does not repeat the request. Rules: PRD §4.4.
- **Expected results**: hand-checked answers used to detect regressions. Rules: PRD §4.5.

## 5. Hard rules

- **Precedence.** PRD owns behaviour; Tech owns code structure. A value is defined in exactly one
  document.
- **Never resolve a contradiction by choosing.** Stop, open a Decisions entry, report it.
- **A task file is a plan, never a source of truth.**
- `docs/old/**` is never authoritative and is never read unless named.
- Load documents by section, grepping `^## ` for live line numbers.
- Changing behaviour updates the owning document in the same commit.
- `node scripts/check-docs.mjs` must pass before a documentation commit.
