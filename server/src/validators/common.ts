import { z } from 'zod';
import { Types } from 'mongoose';

export const objectId = z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid id');
export const optionalObjectId = z.union([objectId, z.literal(''), z.null()]).optional().transform((v) => (v ? v : undefined));
/** Accepts ISO strings / yyyy-mm-dd; empty string → undefined; null → null (clears). */
export const optDate = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined || v === '') return undefined;
    if (v === null) return null;
    const d = v instanceof Date ? v : new Date(v);
    if (isNaN(d.getTime())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid date' });
      return z.NEVER;
    }
    return d;
  });
export const reqDate = z.coerce.date({ invalid_type_error: 'Invalid date' });
export const optStr = (max = 2000) => z.string().trim().max(max).optional().or(z.literal('').transform(() => undefined));
export const reqStr = (max = 2000) => z.string().trim().min(1, 'Required').max(max);
/** Money in minor units (integer, ≥ 0). */
export const money = z.coerce.number().int('Amount must be in minor units (integer)').min(0).max(1e12);
export const positiveMoney = z.coerce.number().int().min(1, 'Amount must be greater than zero').max(1e12);
export const idParam = z.object({ id: objectId });
export const pageQuery = z.object({ page: z.coerce.number().optional(), limit: z.coerce.number().optional() }).passthrough();

/** Boolean that also accepts 'true'/'false' strings, for multipart/form-data endpoints. */
export const formBool = z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean());
