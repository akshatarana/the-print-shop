import fs from 'fs';
import path from 'path';
import { env } from '../config/env';

/**
 * Minimal structured logger: JSON lines to stdout and logs/error.log.
 * Swap for a hosted error tracker (e.g. Sentry) by adding a transport here.
 */
const logDir = path.resolve(__dirname, '../../logs');
if (!env.isTest) fs.mkdirSync(logDir, { recursive: true });

function write(level: 'info' | 'warn' | 'error', message: string, meta?: Record<string, unknown>) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, message, ...meta });
  if (env.isTest && level !== 'error') return;
  (level === 'error' ? console.error : console.log)(line);
  if (level === 'error' && !env.isTest) fs.appendFile(path.join(logDir, 'error.log'), line + '\n', () => {});
}

export const logger = {
  info: (m: string, meta?: Record<string, unknown>) => write('info', m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => write('warn', m, meta),
  error: (m: string, meta?: Record<string, unknown>) => write('error', m, meta),
};
