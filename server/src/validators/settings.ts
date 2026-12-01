import { z } from 'zod';
import { reqStr } from './common';

export const settingsSchema = z.object({
  businessName: reqStr(160).optional(),
  currency: z.string().trim().length(3).toUpperCase().optional(),
  jobTypes: z.array(reqStr(120)).max(100).optional(),
});

export const checklistSchema = z.object({
  jobType: reqStr(120),
  kind: z.enum(['quality', 'production']).default('quality'),
  items: z.array(z.object({ label: reqStr(200), required: z.boolean().default(true) })).min(1).max(50),
});
