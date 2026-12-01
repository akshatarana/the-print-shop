import type { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction) {
  let e: ApiError;
  if (err instanceof ApiError) e = err;
  else if (err instanceof multer.MulterError) e = ApiError.badRequest(err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message);
  else if (err instanceof mongoose.Error.ValidationError) e = ApiError.badRequest(Object.values(err.errors)[0]?.message ?? 'Invalid data');
  else if (err instanceof mongoose.Error.CastError) e = ApiError.badRequest(`Invalid ${err.path}`);
  else if (err?.code === 11000) e = ApiError.conflict('A record with the same unique value already exists', err.keyValue);
  else if (err?.type === 'entity.parse.failed') e = ApiError.badRequest('Malformed JSON');
  else {
    logger.error('Unhandled error', { method: req.method, url: req.originalUrl, user: req.user?.id, err: err?.stack ?? String(err) });
    e = new ApiError(500, 'Something went wrong. The error has been logged.', 'INTERNAL');
  }
  if (e.status >= 500 && err instanceof ApiError) logger.error(e.message, { url: req.originalUrl });
  res.status(e.status).json({ success: false, error: { code: e.code, message: e.message, details: e.details } });
}
