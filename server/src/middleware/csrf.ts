import type { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/ApiError';

/**
 * CSRF defence in depth. The session cookie is SameSite=Strict; in addition every
 * state-changing request must carry the custom X-Requested-With header, which a
 * cross-site HTML form cannot send and cross-origin fetch cannot send without
 * passing our CORS allow-list.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'XMLHttpRequest') {
    return next(new ApiError(403, 'Missing CSRF header', 'CSRF'));
  }
  next();
}
