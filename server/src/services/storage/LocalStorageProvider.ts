import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import type { Readable } from 'stream';
import { ROOT_FOLDER_NAME, StorageProvider, StoredObject } from './StorageProvider';
import { ApiError } from '../../utils/ApiError';

const safeSegment = (s: string) => s.replace(/[^a-zA-Z0-9 ._-]/g, '_').slice(0, 120);

/**
 * Private disk storage used for local development / demos (and as a fallback when
 * Google Drive credentials are not configured). The directory is outside any static
 * route, so files are only reachable through the authenticated /api/files endpoint.
 */
export class LocalStorageProvider implements StorageProvider {
  readonly name = 'local' as const;
  constructor(private baseDir: string) {}

  async upload({ folderSegments, fileName, data }: { folderSegments: string[]; fileName: string; mimeType: string; data: Buffer }): Promise<StoredObject> {
    const segments = [ROOT_FOLDER_NAME, ...folderSegments].map(safeSegment);
    const dir = path.join(this.baseDir, ...segments);
    await fsp.mkdir(dir, { recursive: true });
    const unique = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeSegment(fileName)}`;
    await fsp.writeFile(path.join(dir, unique), data, { mode: 0o600 });
    return { provider: 'local', storageId: path.posix.join(...segments, unique), folderPath: segments.join('/') };
  }

  async download(storageId: string): Promise<Readable> {
    const full = path.resolve(this.baseDir, storageId);
    if (!full.startsWith(path.resolve(this.baseDir) + path.sep)) throw ApiError.forbidden();
    if (!fs.existsSync(full)) throw ApiError.notFound('File is missing from storage');
    return fs.createReadStream(full);
  }
}
