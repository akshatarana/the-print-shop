import type { Readable } from 'stream';

export interface StoredObject {
  provider: 'local' | 'gdrive';
  storageId: string; // Drive file ID or local relative path
  folderPath: string;
}

/**
 * Abstraction over private file storage. The app never hands out provider URLs;
 * every download is streamed through an authenticated, permission-checked API route.
 */
export interface StorageProvider {
  readonly name: 'local' | 'gdrive';
  /** folderSegments e.g. ["Jobs", "PS-2026-0001", "Artwork"] (created if missing, under the root "The Print Shop"). */
  upload(args: { folderSegments: string[]; fileName: string; mimeType: string; data: Buffer }): Promise<StoredObject>;
  download(storageId: string): Promise<Readable>;
}

export const ROOT_FOLDER_NAME = 'The Print Shop';
