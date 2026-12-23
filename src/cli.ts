// npm start: reads the claims of a project folder and writes its results.csv.

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createReader } from './gemini.ts';
import { runPipeline } from './pipeline.ts';
import { writeResults } from './results.ts';

// The folder to work on: the argument, or the folder of this project.
const folder = resolve(process.argv[2] ?? join(import.meta.dirname, '..'));

async function main(): Promise<void> {
  const envFile = join(folder, '.env');
  // A variable that is already set wins over the file.
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(`GEMINI_API_KEY is not set. Add it to ${envFile} (see .env.example) or set it in the environment.`);
  }

  const read = createReader({ apiKey, cacheFolder: join(folder, 'cache') });
  const results = await runPipeline(folder, read, (line) => console.log(line));
  const path = join(folder, 'results.csv');
  writeResults(path, results);

  const count = (decision: string) => results.filter((result) => result.decision === decision).length;
  console.log(['APPROVED', 'REJECTED', 'MANUAL_REVIEW'].map((name) => `${name}: ${count(name)}`).join(', '));
  console.log(`Results written to ${path}`);
}

try {
  await main();
} catch (error) {
  console.error((error as Error).message.replace(/\s+/g, ' '));
  process.exitCode = 1;
}
