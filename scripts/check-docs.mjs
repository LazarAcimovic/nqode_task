#!/usr/bin/env node
// Checks the documents for problems that prose rules cannot prevent (AGENTS.md §10).
// Usage: node scripts/check-docs.mjs [--warnings-as-errors]

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const strict = process.argv.includes('--warnings-as-errors');
const MAX_SECTION_LINES = 150;

const DOCS = { AGENTS: 'AGENTS.md', PRD: 'docs/PRD.md', Tech: 'docs/Tech.md' };
const INDEXED = [DOCS.PRD, DOCS.Tech];
const DECISIONS = 'docs/Decisions.md';
const SOURCES = [...Object.values(DOCS), 'docs/Overview.md', DECISIONS];
const TEMPLATES = ['docs/tasks/TEMPLATE.md', 'docs/refactors/TEMPLATE.md'];
const TRACKERS = ['docs/tasks/active', 'docs/refactors/active'];
const MAY_MENTION_OLD_DOCS = ['AGENTS.md', 'docs/Overview.md'];

// Which commands each sub-tag may use on its Verify: line (AGENTS.md §9.1).
const SUITE = /^(npm test|npm run typecheck|node --test)\b/;
const REGRESSION = /^npm run check\b/;
const DOC_CHECK = /^node scripts\/check-docs\.mjs\b/;
const RED_GREEN_TAGS = ['Pipeline-input', 'Pipeline-extract', 'Pipeline-policy', 'Pipeline-output'];
const GATES = {
  ...Object.fromEntries(RED_GREEN_TAGS.map((tag) => [tag, [SUITE]])),
  'Pipeline-run': [REGRESSION],
  Docs: [DOC_CHECK],
  Test: [SUITE, REGRESSION, DOC_CHECK],
  Refactor: [SUITE, REGRESSION, DOC_CHECK],
  DevOps: [SUITE, REGRESSION, DOC_CHECK],
};
const SUBTASK_LINES = ['Rules:', 'Not in scope:', 'Docs to update:', 'Verify:'];
const NOT_SUBTASKS = /^#### (Overview|Baseline|Out of scope|Rollback)\b/;

const errors = [];
const warnings = [];
const error = (file, line, text) => errors.push(`${file}:${line}  ${text}`);
const warn = (file, line, text) => warnings.push(`${file}:${line}  ${text}`);

const readLines = (file) => readFileSync(join(root, file), 'utf8').split(/\r?\n/);

// Blank out fenced code blocks so their content is not checked, keeping line numbers intact.
function withoutFences(lines) {
  let fence = null;
  return lines.map((line) => {
    const mark = line.match(/^\s*(`{3,})/)?.[1];
    if (mark && fence === null) fence = mark;
    else if (mark && mark.length >= fence.length) fence = null;
    else if (fence === null) return line;
    return '';
  });
}

const plans = TRACKERS.flatMap((folder) =>
  readdirSync(join(root, folder))
    .filter((name) => name.endsWith('.md') && name !== 'index.md')
    .map((name) => ({ folder, name, file: `${folder}/${name}` })),
);
const indexes = TRACKERS.map((folder) => `${folder}/index.md`);

const text = {};
for (const file of [...SOURCES, ...indexes, ...plans.map((plan) => plan.file)]) {
  if (existsSync(join(root, file))) text[file] = withoutFences(readLines(file));
  else error(file, 1, 'required document is missing');
}

// Section numbers that exist in each document.
const sections = {};
for (const [name, file] of Object.entries(DOCS)) {
  sections[name] = new Set(
    (text[file] ?? []).map((line) => line.match(/^#{2,3} (\d+(?:\.\d+)*)\.? /)?.[1]).filter(Boolean),
  );
}

// 1. Section index drift
for (const file of INDEXED) {
  const lines = text[file] ?? [];
  const headings = new Map();
  const rows = new Map();
  let inIndex = false;
  lines.forEach((line, i) => {
    if (line.startsWith('## ')) inIndex = line === '## Section index';
    const heading = line.match(/^## (\d+)\. (.+)$/);
    if (heading) headings.set(heading[1], { title: heading[2].trim(), line: i + 1 });
    const row = inIndex && line.match(/^\| (\d+) \| (.+?) \|(.*)$/);
    if (!row) return;
    rows.set(row[1], { title: row[2].trim(), line: i + 1 });
    if (/\d+\s*[-–]\s*\d+/.test(row[2]) || row[3].trim()) {
      error(file, i + 1, 'section index row must not carry line numbers');
    }
  });
  for (const [id, row] of rows) {
    if (headings.get(id)?.title !== row.title) {
      error(file, row.line, `index row "${id} ${row.title}" has no matching heading`);
    }
  }
  for (const [id, heading] of headings) {
    if (!rows.has(id)) error(file, heading.line, `heading "${id}. ${heading.title}" is not in the section index`);
  }
}

// 2. Dangling section references, 3. dangling decision references, 9. mentions of old documents
const decisionLines = text[DECISIONS] ?? [];
const decisionIds = decisionLines.map((line) => line.match(/^### (D-\d{3}) — /)?.[1]).filter(Boolean);
for (const [file, lines] of Object.entries(text)) {
  const self = Object.keys(DOCS).find((name) => DOCS[name] === file);
  lines.forEach((line, i) => {
    let target = self;
    for (const ref of line.matchAll(/(?:\b(AGENTS|PRD|Tech)(?:\.md)?`?\s+)?§(\d+(?:\.\d+)*)/g)) {
      target = ref[1] ?? target;
      if (!target) error(file, i + 1, `§${ref[2]} does not say which document it means`);
      else if (!sections[target].has(ref[2])) error(file, i + 1, `${target} §${ref[2]} does not exist`);
    }
    for (const [id] of line.matchAll(/\bD-\d{3}\b/g)) {
      if (!decisionIds.includes(id)) error(file, i + 1, `${id} has no entry in ${DECISIONS}`);
    }
    if (line.includes('docs/old') && !MAY_MENTION_OLD_DOCS.includes(file)) {
      error(file, i + 1, 'docs/old must not be referenced here');
    }
  });
}

// 3 and 10. Decision log shape, and open decisions
const open = [];
decisionIds.forEach((id, i) => {
  const expected = `D-${String(i + 1).padStart(3, '0')}`;
  const start = decisionLines.findIndex((line) => line.startsWith(`### ${id} — `));
  if (id !== expected) error(DECISIONS, start + 1, `expected ${expected} here, found ${id}`);
  const next = decisionLines.findIndex((line, n) => n > start && line.startsWith('### '));
  const entry = decisionLines.slice(start, next === -1 ? undefined : next);
  const status = entry.join('\n').match(/\*\*Decided:\*\* \d{4}-\d{2}-\d{2} · \*\*Status:\*\* (.+)/)?.[1];
  if (!/^(Accepted|OPEN|N\/A|Superseded by D-\d{3})$/.test(status ?? '')) {
    error(DECISIONS, start + 1, `${id} has no valid date and status line`);
  }
  for (const label of ['**Answer:**', '**Lives in:**', '**Why:**']) {
    if (!entry.some((line) => line.startsWith(label))) error(DECISIONS, start + 1, `${id} has no ${label} line`);
  }
  if (status === 'OPEN') {
    const livesIn = entry.find((line) => line.startsWith('**Lives in:**'))?.slice(14) ?? '';
    open.push(`${id} blocks ${livesIn}: ${decisionLines[start].slice(12)}`);
  }
});

// 7. Documented paths that do not exist. The decision log may name deleted files.
for (const file of SOURCES.filter((source) => source !== DECISIONS)) {
  (text[file] ?? []).forEach((line, i) => {
    for (const [, path] of line.matchAll(/`([.\w][\w./-]*\/[\w./-]*)`/g)) {
      if (/YYYY|NN|^docs\/old/.test(path)) continue;
      if (!existsSync(join(root, path))) error(file, i + 1, `path ${path} does not exist`);
    }
  });
}

// 8. Section size, counting real lines including code blocks
for (const file of [...SOURCES, ...TEMPLATES].filter((source) => source !== DECISIONS)) {
  if (!existsSync(join(root, file))) {
    error(file, 1, 'required document is missing');
    continue;
  }
  const lines = withoutFences(readLines(file));
  const starts = lines.flatMap((line, i) => (line.startsWith('## ') ? [i] : []));
  starts.forEach((start, n) => {
    const size = (starts[n + 1] ?? lines.length) - start;
    if (size > MAX_SECTION_LINES) {
      error(file, start + 1, `"${lines[start]}" has ${size} lines; the limit is ${MAX_SECTION_LINES}`);
    }
  });
}

// 4, 5 and 11. Subtask contracts. Returns progress as "ticked/total".
function checkPlan(file) {
  const lines = text[file];
  const starts = lines.flatMap((line, i) => (line.startsWith('#### ') ? [i] : []));
  let total = 0;
  let done = 0;
  starts.forEach((start, n) => {
    if (NOT_SUBTASKS.test(lines[start])) return;
    total += 1;
    const body = lines.slice(start + 1, starts[n + 1]);
    const boxes = body.filter((line) => /^- \[[ xX]\]/.test(line));
    if (boxes.length === 0) error(file, start + 1, 'subtask has no checkbox');
    else if (boxes.every((line) => !line.startsWith('- [ ]'))) done += 1;

    const [, id, tag] = lines[start].match(/^#### (R?\d+[a-z]?\.\d+) — ([\w-]+): \S/) ?? [];
    if (!id) {
      error(file, start + 1, 'heading must be "#### <id> — <sub-tag>: <title>"');
      return;
    }
    if (!Object.hasOwn(GATES, tag)) {
      error(file, start + 1, `"${tag}" is not a sub-tag from AGENTS §9`);
      return;
    }
    for (const label of SUBTASK_LINES) {
      if (!body.some((line) => line.startsWith(label))) error(file, start + 1, `${id} has no "${label}" line`);
    }
    for (const label of RED_GREEN_TAGS.includes(tag) ? ['- Commit (red):', '- Commit (green):'] : ['- Commit:']) {
      if (!body.some((line) => line.startsWith(label))) error(file, start + 1, `${id} has no "${label}" line`);
    }
    body.forEach((line, i) => {
      const at = start + i + 2;
      if (line.startsWith('Rules:')) {
        const fragments = line.slice(6).replace(/\([^)]*\)/g, '').split(',').map((part) => part.trim());
        for (const fragment of fragments) {
          if (!/^((PRD|Tech|AGENTS) §\d|§\d|D-\d{3}\b|none\b)/.test(fragment)) {
            error(file, at, `"Rules:" may not name "${fragment}"`);
          }
        }
      }
      if (line.startsWith('Verify:')) {
        const commands = [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
        if (commands.length === 0) error(file, at, '"Verify:" must hold a command in backticks');
        for (const command of commands) {
          if (!GATES[tag].some((gate) => gate.test(command))) {
            error(file, at, `"${command}" is outside the gate of ${tag}`);
          }
        }
      }
    });
  });
  if (total === 0) warn(file, 1, 'has no subtasks');
  return `${done}/${total}`;
}

// 6. Index drift, for both trackers
for (const folder of TRACKERS) {
  const index = `${folder}/index.md`;
  const listed = new Map();
  (text[index] ?? []).forEach((line, i) => {
    const name = line.startsWith('|') && line.match(/\(([^()]+\.md)\)/)?.[1];
    if (name) listed.set(name, { line: i + 1, progress: line.split('|')[3]?.trim() });
  });
  const files = plans.filter((plan) => plan.folder === folder);
  for (const { name, file } of files) {
    const progress = checkPlan(file);
    const row = listed.get(name);
    if (!row) error(index, 1, `${name} has no row`);
    else if (row.progress !== progress) {
      error(index, row.line, `progress of ${name} is ${row.progress}, but the file says ${progress}`);
    }
  }
  for (const [name, row] of listed) {
    if (!files.some((plan) => plan.name === name)) error(index, row.line, `${name} does not exist`);
  }
}

if (open.length > 0) console.log(`OPEN decisions:\n${open.map((line) => `  ${line}`).join('\n')}`);
if (warnings.length > 0) console.warn(`Warnings:\n${warnings.map((line) => `  ${line}`).join('\n')}`);
if (errors.length > 0) console.error(`Errors:\n${errors.map((line) => `  ${line}`).join('\n')}`);
const failed = errors.length > 0 || (strict && warnings.length > 0);
console.log(failed ? 'check-docs: failed' : 'check-docs: ok');
process.exit(failed ? 1 : 0);
