import type { Request } from 'express';
import type { ClientSession } from 'mongoose';
import sharp from 'sharp';
import { FileReference, Job } from '../models';
import { CATEGORY_FOLDER, FileCategory, JobStage } from '../models/common';
import { getStorage, getStorageFor } from './storage';
import { canSeeJob } from './jobAccess';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';

export interface SaveFileOptions {
  category: FileCategory;
  job?: { _id: any; jobNumber: string } | null;
  enquiryRef?: string; // folder for pre-job files, e.g. quotations
  enquiryId?: any;
  stage?: JobStage;
  sensitive?: boolean;
  compressImage?: boolean;
}

function folderFor(opts: SaveFileOptions): string[] {
  const sub = CATEGORY_FOLDER[opts.category];
  if (opts.job) return ['Jobs', opts.job.jobNumber, sub];
  if (opts.enquiryRef) return ['Enquiries', opts.enquiryRef, sub];
  return ['General', sub];
}

/** Stores the original file and, for images, a compressed web-friendly copy. */
export async function saveUpload(req: Request, file: Express.Multer.File, opts: SaveFileOptions, session?: ClientSession) {
  const storage = getStorage();
  const folderSegments = folderFor(opts);
  const base = {
    category: opts.category,
    stage: opts.stage,
    job: opts.job?._id,
    jobNumber: opts.job?.jobNumber,
    enquiry: opts.enquiryId,
    sensitive: !!opts.sensitive,
    uploadedBy: req.user!.id,
  };

  const stored = await storage.upload({ folderSegments, fileName: file.originalname, mimeType: file.mimetype, data: file.buffer });
  const [original] = await FileReference.create(
    [{ ...base, ...stored, originalName: file.originalname, mimeType: file.mimetype, size: file.size, variant: 'original' }],
    { session },
  );

  let compressed = null;
  if (opts.compressImage && /^image\/(jpeg|png|webp|heic|heif)$/.test(file.mimetype)) {
    try {
      const out = await sharp(file.buffer).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
      const name = file.originalname.replace(/\.[^.]+$/, '') + '-compressed.jpg';
      const s2 = await storage.upload({ folderSegments, fileName: name, mimeType: 'image/jpeg', data: out });
      [compressed] = await FileReference.create(
        [{ ...base, ...s2, originalName: name, mimeType: 'image/jpeg', size: out.length, variant: 'compressed', variantOf: original._id }],
        { session },
      );
    } catch (e: any) {
      // e.g. HEIC without codec support – keep the original only.
      logger.warn('Image compression failed; original kept', { name: file.originalname, err: e?.message });
    }
  }
  return { original, compressed };
}

/** Throws unless the user may download this file. */
export async function assertCanAccessFile(req: Request, file: any) {
  if (file.sensitive && !can(req, P.FINANCE_VIEW)) throw ApiError.notFound('File not found');
  if (file.category === 'quotation' && !can(req, P.ENQUIRIES_VIEW) && !can(req, P.FINANCE_VIEW)) throw ApiError.notFound('File not found');
  if (file.job) {
    const job = await Job.findById(file.job).select('assignees').lean();
    if (!job || !canSeeJob(req, job)) throw ApiError.notFound('File not found');
    return;
  }
  if (file.enquiry) {
    if (!can(req, P.ENQUIRIES_VIEW)) throw ApiError.notFound('File not found');
    return;
  }
  if (file.category === 'expense' && can(req, P.FINANCE_VIEW)) return;
  if (String(file.uploadedBy) !== req.user!.id && !can(req, P.JOBS_VIEW_ALL)) throw ApiError.notFound('File not found');
}

export function openFileStream(file: { provider: 'local' | 'gdrive'; storageId: string }) {
  return getStorageFor(file.provider).download(file.storageId);
}
