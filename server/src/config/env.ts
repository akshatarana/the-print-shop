import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing required environment variable ${name}`);
  return v;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';

export const env = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 4000),
  clientOrigins: (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
  mongoUri: required('MONGODB_URI', nodeEnv === 'test' ? 'mongodb://localhost:27017/printshop_test?replicaSet=rs0' : undefined),
  jwtSecret: required('JWT_SECRET', nodeEnv === 'test' ? 'test-secret-test-secret-test-secret' : undefined),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  storageDriver: (process.env.STORAGE_DRIVER ?? 'local') as 'local' | 'gdrive',
  localStorageDir: path.resolve(__dirname, '../..', process.env.LOCAL_STORAGE_DIR ?? './storage'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 25),
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    refreshToken: process.env.GOOGLE_REFRESH_TOKEN ?? '',
    rootFolderId: process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID ?? '',
  },
  jobNumberPrefix: process.env.JOB_NUMBER_PREFIX ?? 'PS',
};

if (env.isProd && env.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}
