import { Schema, model } from 'mongoose';
import { ALL_JOB_STAGES } from './common';

const jobStatusHistorySchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    fromStage: { type: String, enum: ALL_JOB_STAGES },
    toStage: { type: String, enum: ALL_JOB_STAGES, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: String,
    override: { type: Schema.Types.ObjectId, ref: 'JobOverride' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
export const JobStatusHistory = model('JobStatusHistory', jobStatusHistorySchema);
