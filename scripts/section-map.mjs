#!/usr/bin/env node
// Prints the current line range of every "## " section, so agents can read one section at a time.
// Runs as a SessionStart hook. Use --plain to see the text an agent sees.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const FILES = ['docs/PRD.md', 'docs/Tech.md'];

function mapFile(file) {
  const lines = readFileSync(join(root, file), 'utf8').trimEnd().split(/\r?\n/);
  let inFence = false;
  const starts = [];
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) inFence = !inFence;
    else if (!inFence && line.startsWith('## ')) starts.push(i);
  });
  const rows = starts.map((start, n) => `${start + 1}-${starts[n + 1] ?? lines.length} ${lines[start]}`);
  return [file, ...rows].join('\n');
}

const map = [
  'Section map (live line ranges; Read with offset and limit):',
  ...FILES.filter((file) => existsSync(join(root, file))).map(mapFile),
].join('\n\n');

if (process.argv.includes('--plain')) {
  console.log(map);
} else {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: map } }));
}
