// The input stage: loads the claims, the policy limits, the rates and the PDF files.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { parseCents } from './money.ts';

const CLAIM_COLUMNS = ['id', 'employee', 'submitted_date', 'amount_eur', 'description', 'document'] as const;

type ClaimRow = Record<(typeof CLAIM_COLUMNS)[number], string>;

export type Claim = {
  id: string;
  employee: string;
  submittedDate: string;
  amountCents: number;
  description: string;
  document: string;
};

// Parses the text of a file, naming the file when it cannot be parsed.
function parseFile<Parsed>(path: string, parseText: (text: string) => Parsed): Parsed {
  const text = readFileSync(path, 'utf8');
  try {
    return parseText(text);
  } catch (error) {
    throw new Error(`${path}: ${(error as Error).message}`);
  }
}

export function loadClaims(path: string): Claim[] {
  const rows = parseFile(path, (text) =>
    parse<ClaimRow>(text, {
      bom: true,
      columns: (header: string[]) => {
        const missing = CLAIM_COLUMNS.find((column) => !header.includes(column));
        if (missing) throw new Error(`missing column ${missing}`);
        return header;
      },
    }),
  );

  const ids = new Set<string>();
  return rows.map((row, index) => {
    const place = `${path}: row ${index + 2}`; // row 1 is the header
    if (row.id === '') throw new Error(`${place}, column id: the value is empty`);
    if (ids.has(row.id)) throw new Error(`${place}: repeated id "${row.id}"`);
    ids.add(row.id);

    let amountCents: number;
    try {
      amountCents = parseCents(row.amount_eur);
    } catch (error) {
      throw new Error(`${place}, column amount_eur: ${(error as Error).message}`);
    }

    return {
      id: row.id,
      employee: row.employee,
      submittedDate: row.submitted_date,
      amountCents,
      description: row.description,
      document: row.document,
    };
  });
}

function loadJson<Schema extends z.ZodType>(path: string, schema: Schema): z.output<Schema> {
  const result = schema.safeParse(parseFile(path, (text): unknown => JSON.parse(text)));
  if (!result.success) throw new Error(`${path}: ${z.prettifyError(result.error)}`);
  return result.data;
}

const euros = z
  .number()
  .nonnegative()
  .refine((value) => /^\d+(\.\d{1,2})?$/.test(String(value)), 'must be an amount in whole cents')
  .transform((value) => parseCents(String(value)));

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be a time such as 22:00');

const policySchema = z
  .strictObject({
    mealLimitEur: euros,
    clientMealLimitEur: euros,
    accommodationPerNightLimitEur: euros,
    largePurchaseLimitEur: euros,
    conversionTolerancePercent: z.number().nonnegative(),
    nightTaxiFrom: timeOfDay,
    nightTaxiUntil: timeOfDay,
  })
  .transform((file) => ({
    mealLimitCents: file.mealLimitEur,
    clientMealLimitCents: file.clientMealLimitEur,
    accommodationPerNightLimitCents: file.accommodationPerNightLimitEur,
    largePurchaseLimitCents: file.largePurchaseLimitEur,
    conversionTolerancePercent: file.conversionTolerancePercent,
    nightTaxiFrom: file.nightTaxiFrom,
    nightTaxiUntil: file.nightTaxiUntil,
  }));

export type Policy = z.output<typeof policySchema>;

export function loadPolicy(path: string): Policy {
  return loadJson(path, policySchema);
}

const ratesSchema = z.strictObject({
  source: z.string().min(1),
  date: z.iso.date(),
  unitsPerEur: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive()),
});

export type Rates = z.output<typeof ratesSchema>;

export function loadRates(path: string): Rates {
  return loadJson(path, ratesSchema);
}

export type DocumentFile =
  | { ok: true; bytes: Buffer; hash: string }
  | { ok: false; reason: string; hash?: string };

export function loadDocument(path: string): DocumentFile {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    return { ok: false, reason: missing ? 'the file is missing' : 'the file cannot be read' };
  }

  const hash = createHash('sha256').update(bytes).digest('hex');
  if (bytes.length === 0) return { ok: false, reason: 'the file is empty', hash };
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) return { ok: false, reason: 'the file is not a PDF', hash };
  // A complete PDF ends with this marker, so a cut-off file does not have it.
  if (!bytes.subarray(-1024).includes('%%EOF')) return { ok: false, reason: 'the PDF is damaged', hash };
  return { ok: true, bytes, hash };
}
