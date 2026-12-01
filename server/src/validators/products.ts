import { z } from 'zod';
import { optStr, reqStr } from './common';

const slugRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const productSchema = z.object({
  name: reqStr(120),
  slug: z.string().trim().toLowerCase().regex(slugRe, 'Use lowercase letters, numbers and hyphens').max(140).optional().or(z.literal('').transform(() => undefined)),
  category: reqStr(120),
  shortDescription: optStr(300),
  description: optStr(4000),
  features: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  startingPrice: z.union([z.coerce.number().int().min(0).max(1e12), z.null()]).optional(),
  priceUnit: optStr(60),
  leadTime: optStr(80),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(-10000).max(10000).default(0),
});
export const productUpdateSchema = productSchema.partial();

export const productListQuery = z.object({ q: z.string().max(100).optional(), category: z.string().max(120).optional(), includeArchived: z.enum(['true', 'false']).optional() });

/** Public enquiry from the website catalogue. `website` is a honeypot field that must stay empty. */
export const publicEnquirySchema = z.object({
  name: reqStr(160),
  phone: z.string().trim().min(6, 'Enter a valid phone number').max(40).regex(/^[+\d][\d\s()-]{5,}$/, 'Enter a valid phone number'),
  email: z.string().trim().email('Enter a valid email').max(200).optional().or(z.literal('').transform(() => undefined)),
  company: optStr(160),
  productId: z.string().regex(/^[a-f0-9]{24}$/).optional().or(z.literal('').transform(() => undefined)),
  quantity: z.coerce.number().int().min(1).max(1e7).optional().or(z.literal('').transform(() => undefined)),
  message: reqStr(2000),
  website: z.string().max(0, 'Invalid submission').optional(),
});
