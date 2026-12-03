import { z } from 'zod';
import { ENQUIRY_SOURCES } from '../models/common';
import { optStr, reqStr } from './common';
export const customerSchema = z.object({
  name: reqStr(160),
  company: optStr(160),
  phone: z.string().trim().min(5, 'Enter a valid phone number').max(40),
  email: z.string().trim().email().optional().or(z.literal('').transform(() => undefined)),
  address: optStr(500),
  source: z.enum(ENQUIRY_SOURCES).optional(),
  notes: optStr(2000),
});
export const customerUpdateSchema = customerSchema.partial();
