import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import routes from './routes';
import { csrfGuard } from './middleware/csrf';
import { errorHandler, notFound } from './middleware/error';

export function createApp(opts: { logRequests?: boolean } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cors({ origin: env.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  if (!env.isTest && opts.logRequests !== false) app.use(morgan(env.isProd ? 'combined' : 'dev'));

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', time: new Date().toISOString() } });
  });

  app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: env.isTest ? 100000 : 600, standardHeaders: 'draft-7', legacyHeaders: false }));
  app.use('/api', csrfGuard, routes);
  app.use('/api', notFound);

  // In production the Express server can also serve the built React client.
  const clientDist = path.resolve(__dirname, '../../client/dist');
  const clientDistBuilt = path.resolve(__dirname, '../../../client/dist');
  const dist = fs.existsSync(clientDist) ? clientDist : fs.existsSync(clientDistBuilt) ? clientDistBuilt : null;
  if (dist && env.isProd) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
