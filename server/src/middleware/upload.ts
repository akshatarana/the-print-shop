import multer from 'multer';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

export const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const DOC_MIME = [
  'application/pdf',
  'image/svg+xml',
  'image/tiff',
  'application/postscript', // .ai / .eps
  'application/illustrator',
  'image/vnd.adobe.photoshop',
  'application/x-photoshop',
  'application/octet-stream', // .cdr / .ai from some browsers – extension checked below
  'application/zip',
];
const DESIGN_EXT = /\.(pdf|ai|eps|psd|cdr|svg|tif|tiff|zip|jpe?g|png|webp|heic|heif)$/i;

function makeUploader(allowed: string[], requireDesignExt: boolean) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 10 },
    fileFilter: (_req, file, cb) => {
      if (!allowed.includes(file.mimetype)) return cb(ApiError.badRequest(`File type ${file.mimetype} is not allowed`));
      if (requireDesignExt && !DESIGN_EXT.test(file.originalname)) return cb(ApiError.badRequest('Unsupported file extension'));
      cb(null, true);
    },
  });
}

/** Photos only (production / QC / delivery). */
export const uploadImages = makeUploader(IMAGE_MIME, false);
/** Artwork, references, quotations, evidence. */
export const uploadDocs = makeUploader([...IMAGE_MIME, ...DOC_MIME], true);

/** CSV / Excel files for the customer and job import (browsers report CSV under several types). */
const SHEET_MIME = [
  'text/csv',
  'text/plain',
  'application/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
];
export const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!SHEET_MIME.includes(file.mimetype) || !/\.(csv|xlsx)$/i.test(file.originalname)) {
      return cb(ApiError.badRequest('Upload a .csv or .xlsx file (use the template)'));
    }
    cb(null, true);
  },
});
