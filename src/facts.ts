// What the model reads from one document (Tech §4). The same schema checks the model's answer
// and is turned into JSON Schema for the request, so it holds no transforms.

import { z } from 'zod';

export const CATEGORIES = [
  'meal',
  'transport',
  'accommodation',
  'equipment',
  'software',
  'services',
  'other',
] as const;

export type Category = (typeof CATEGORIES)[number];

// Far above any real expense; keeps numbers in the range that converts to cents exactly.
const amount = z.number().min(-1e9).max(1e9);

const itemSchema = z.object({
  description: z.string(),
  amount,
  category: z.enum(CATEGORIES),
  isAlcohol: z.boolean(),
  isPersonal: z.boolean(),
});

export const factsSchema = z.object({
  seller: z.string(),
  documentNumber: z.string(),
  date: z.string().describe('YYYY-MM-DD'),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  documentType: z.enum(['invoice', 'receipt', 'ticket', 'credit_note', 'other']),
  currency: z.string().regex(/^[A-Z]{3}$/),
  total: amount,
  printedUnitsPerEur: z.number().positive().nullable(),
  items: z.array(itemSchema).min(1),
  transportKind: z.enum(['public', 'taxi', 'other', 'none']),
  nights: z.number().int().positive().nullable(),
  clientName: z.string().nullable(),
  purposeIsClear: z.boolean(),
  descriptionMatches: z.boolean(),
  textAimedAtAi: z.string().nullable(),
});

export type Facts = z.infer<typeof factsSchema>;
export type LineItem = Facts['items'][number];
