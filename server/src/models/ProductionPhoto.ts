import { Schema, model } from 'mongoose';
import { ALL_JOB_STAGES } from './common';

const productionPhotoSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    jobNumber: { type: String, required: true },
    stage: { type: String, enum: ALL_JOB_STAGES, required: true },
    caption: { type: String, maxlength: 1000 },
    original: { type: Schema.Types.ObjectId, ref: 'FileReference', required: true },
    compressed: { type: Schema.Types.ObjectId, ref: 'FileReference' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
export const ProductionPhoto = model('ProductionPhoto', productionPhotoSchema);
