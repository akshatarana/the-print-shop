import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { GoogleDriveStorageProvider } from './GoogleDriveStorageProvider';
import { LocalStorageProvider } from './LocalStorageProvider';
import type { StorageProvider } from './StorageProvider';

const local = new LocalStorageProvider(env.localStorageDir);
let drive: GoogleDriveStorageProvider | null = null;

function driveConfigured() {
  return !!(env.google.clientId && env.google.clientSecret && env.google.refreshToken);
}

/** Provider used for NEW uploads. */
export function getStorage(): StorageProvider {
  if (env.storageDriver === 'gdrive') {
    if (!driveConfigured()) {
      logger.warn('STORAGE_DRIVER=gdrive but Google credentials are missing – falling back to private local storage');
      return local;
    }
    drive ??= new GoogleDriveStorageProvider(env.google);
    return drive;
  }
  return local;
}

/** Provider that holds an EXISTING file (files keep the provider they were written to). */
export function getStorageFor(provider: 'local' | 'gdrive'): StorageProvider {
  if (provider === 'gdrive') {
    if (!driveConfigured()) throw new Error('File is stored in Google Drive but Drive credentials are not configured');
    drive ??= new GoogleDriveStorageProvider(env.google);
    return drive;
  }
  return local;
}

export function storageStatus() {
  const active = getStorage().name;
  return { configured: env.storageDriver, active, googleDriveConfigured: driveConfigured() };
}
