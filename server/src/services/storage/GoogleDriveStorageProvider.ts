import { Readable } from 'stream';
import { drive as driveApi, drive_v3 } from '@googleapis/drive';
import { OAuth2Client } from 'google-auth-library';
import { ROOT_FOLDER_NAME, StorageProvider, StoredObject } from './StorageProvider';
import { logger } from '../../utils/logger';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

/**
 * Google Drive storage using the business's own Google account (OAuth refresh token).
 * Files are created inside a private folder tree and are never shared publicly
 * (no permissions are added), so they are only reachable through this server.
 *
 * Folder layout: The Print Shop/Jobs/PS-2026-0001/{Artwork,References,Design Approvals,Production,Quality Check,Delivery}
 */
export class GoogleDriveStorageProvider implements StorageProvider {
  readonly name = 'gdrive' as const;
  private drive: drive_v3.Drive;
  private folderCache = new Map<string, string>(); // "a/b/c" -> folderId

  constructor(opts: { clientId: string; clientSecret: string; refreshToken: string; rootFolderId?: string }) {
    const auth = new OAuth2Client(opts.clientId, opts.clientSecret);
    auth.setCredentials({ refresh_token: opts.refreshToken });
    this.drive = driveApi({ version: 'v3', auth });
    if (opts.rootFolderId) this.folderCache.set(ROOT_FOLDER_NAME, opts.rootFolderId);
  }

  private async withRetry<T>(fn: () => Promise<T>, label: string, attempts = 3): Promise<T> {
    let lastErr: unknown;
    for (let i = 0; i < attempts; i++) {
      try {
        return await fn();
      } catch (e: any) {
        lastErr = e;
        const status = e?.code ?? e?.response?.status;
        const retryable = !status || status === 429 || status >= 500;
        logger.warn('Google Drive call failed', { label, attempt: i + 1, status, message: e?.message });
        if (!retryable) break;
        await new Promise((r) => setTimeout(r, 500 * 2 ** i));
      }
    }
    throw lastErr;
  }

  private async findOrCreateFolder(name: string, parentId: string | null): Promise<string> {
    const escaped = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const q = [`mimeType='${FOLDER_MIME}'`, `name='${escaped}'`, 'trashed=false', parentId ? `'${parentId}' in parents` : `'root' in parents`].join(' and ');
    const found = await this.withRetry(
      () => this.drive.files.list({ q, fields: 'files(id)', spaces: 'drive', supportsAllDrives: true, includeItemsFromAllDrives: true }),
      'folder.list',
    );
    const existing = found.data.files?.[0]?.id;
    if (existing) return existing;
    const created = await this.withRetry(
      () =>
        this.drive.files.create({
          requestBody: { name, mimeType: FOLDER_MIME, parents: parentId ? [parentId] : undefined },
          fields: 'id',
          supportsAllDrives: true,
        }),
      'folder.create',
    );
    return created.data.id!;
  }

  private async ensurePath(segments: string[]): Promise<string> {
    const full = [ROOT_FOLDER_NAME, ...segments];
    let parent: string | null = null;
    for (let i = 0; i < full.length; i++) {
      const key = full.slice(0, i + 1).join('/');
      let id = this.folderCache.get(key);
      if (!id) {
        id = await this.findOrCreateFolder(full[i], parent);
        this.folderCache.set(key, id);
      }
      parent = id;
    }
    return parent!;
  }

  async upload({ folderSegments, fileName, mimeType, data }: { folderSegments: string[]; fileName: string; mimeType: string; data: Buffer }): Promise<StoredObject> {
    const folderId = await this.ensurePath(folderSegments);
    const res = await this.withRetry(
      () =>
        this.drive.files.create({
          requestBody: { name: fileName, parents: [folderId] },
          media: { mimeType, body: Readable.from(data) },
          fields: 'id',
          supportsAllDrives: true,
        }),
      'file.create',
    );
    return { provider: 'gdrive', storageId: res.data.id!, folderPath: [ROOT_FOLDER_NAME, ...folderSegments].join('/') };
  }

  async download(storageId: string): Promise<Readable> {
    const res = await this.withRetry(
      () => this.drive.files.get({ fileId: storageId, alt: 'media', supportsAllDrives: true }, { responseType: 'stream' }),
      'file.get',
    );
    return res.data as unknown as Readable;
  }
}
