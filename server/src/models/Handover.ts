import { Schema, model } from 'mongoose';
import { ALL_JOB_STAGES } from './common';

const handoverSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    jobNumber: { type: String, required: true },
    fromUser: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    toUser: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    stage: { type: String, enum: ALL_JOB_STAGES, required: true },
    workCompleted: { type: String, required: true, maxlength: 4000 },
    pendingWork: { type: String, maxlength: 4000 },
    issues: { type: String, maxlength: 4000 },
    nextAction: { type: String, maxlength: 1000 },
    acknowledgedAt: Date,
  },
  { timestamps: true },
);
export const Handover = model('Handover', handoverSchema);
