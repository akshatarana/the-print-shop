import { Schema, model } from 'mongoose';
import { ALL_JOB_STAGES, FILE_CATEGORIES } from './common';

/** Metadata for every stored file. Bytes live in Google Drive (or private local disk). */
const fileReferenceSchema = new Schema(
  {
    provider: { type: String, enum: ['local', 'gdrive'], required: true },
    storageId: { type: String, required: true }, // Drive file ID or local relative path
    folderPath: String, // "The Print Shop/Jobs/PS-2026-0001/Artwork"
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    category: { type: String, enum: FILE_CATEGORIES, required: true },
    stage: { type: String, enum: ALL_JOB_STAGES },
    job: { type: Schema.Types.ObjectId, ref: 'Job', index: true },
    jobNumber: String,
    enquiry: { type: Schema.Types.ObjectId, ref: 'Enquiry' },
    variant: { type: String, enum: ['original', 'compressed'], default: 'original' },
    variantOf: { type: Schema.Types.ObjectId, ref: 'FileReference' },
    sensitive: { type: Boolean, default: false }, // payment evidence / expense receipts
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
export const FileReference = model('FileReference', fileReferenceSchema);
