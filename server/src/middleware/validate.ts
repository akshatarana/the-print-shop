import type { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { ApiError } from '../utils/ApiError';

type Part = 'body' | 'query' | 'params';

/** Validates and replaces req[part] with the parsed (coerced, stripped) value. */
export const validate =
  (schema: ZodSchema, part: Part = 'body') =>
  (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(ApiError.badRequest(details[0] ? `${details[0].path || 'input'}: ${details[0].message}` : 'Invalid input', details));
    }
    if (part === 'query') Object.defineProperty(req, 'query', { value: result.data, writable: true });
    else (req as any)[part] = result.data;
    next();
  };
