import { Schema, model } from 'mongoose';

/** Append-only audit trail. */
const activityLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: String,
    action: { type: String, required: true, index: true }, // e.g. job.stage_changed
    entityType: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId },
    job: { type: Schema.Types.ObjectId, ref: 'Job', index: true },
    jobNumber: String,
    summary: { type: String, required: true },
    data: Schema.Types.Mixed, // before/after values
    sensitive: { type: Boolean, default: false }, // financial – hidden from non-finance roles
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
activityLogSchema.index({ createdAt: -1 });
export const ActivityLog = model('ActivityLog', activityLogSchema);
